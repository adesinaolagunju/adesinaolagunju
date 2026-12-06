"""Disposable local BFF auth smoke test. Requires a frontend production build."""
import json
import io
import os
import signal
import socket
import subprocess
import tempfile
import threading
import urllib.error
import urllib.request
from http.cookies import SimpleCookie
from pathlib import Path
from unittest.mock import patch
from wsgiref.simple_server import WSGIRequestHandler, make_server
from PIL import Image

os.environ.update({
    'DJANGO_SETTINGS_MODULE': 'config.test_settings',
    'PYTHON_DOTENV_DISABLED': '1',
    'SECRET_KEY': 'isolated-test-key',
    'ALLOWED_HOSTS': '127.0.0.1,localhost',
})
os.environ.pop('DATABASE_URL', None)
if not os.environ.get('POSTGRES_TEST_URL'):
    raise SystemExit('POSTGRES_TEST_URL is required for integration auth tests (PostgreSQL only).')
if not os.environ.get('TEST_DATABASE_NAME', '').startswith('test_'):
    raise SystemExit('TEST_DATABASE_NAME must be a separate name starting with test_.')

import django  # noqa: E402
from django.conf import settings  # noqa: E402

django.setup()
settings.CLOUDINARY_CLOUD_NAME = 'test-cloud'
settings.CLOUDINARY_API_KEY = 'test-key'
settings.CLOUDINARY_API_SECRET = 'test-secret'
from django.contrib.auth import get_user_model  # noqa: E402
from django.core.management import call_command  # noqa: E402
from django.core.wsgi import get_wsgi_application  # noqa: E402

call_command('migrate', verbosity=0, interactive=False)
owner = get_user_model().objects.create_superuser(username='test-admin', password='test-password')
get_user_model().objects.create_superuser(username='other-admin', password='test-password')
from core.content_services import create_profile  # noqa: E402
from core.models import MediaAsset  # noqa: E402
preview = create_profile(actor=owner, slug='isolated-preview', display_name='Isolated preview marker')
inline_asset = MediaAsset.objects.create(
    owner=owner, public_id='personal-brand/media/' + 'a' * 32, resource_type='image', width=640, height=480,
    format='png', size=128, alt='Inline fixture image', visibility='public', checksum='a' * 64,
    upload_status='ready',
)


class QuietWSGI(WSGIRequestHandler):
    def log_message(self, *args):
        pass


django_server = make_server('127.0.0.1', 0, get_wsgi_application(), handler_class=QuietWSGI)
threading.Thread(target=django_server.serve_forever, daemon=True).start()
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
origin = f'http://127.0.0.1:{port}'
env = {**os.environ, 'BACKEND_URL': f'http://127.0.0.1:{django_server.server_port}',
       'INTERNAL_AUTH_SECRET': settings.INTERNAL_AUTH_SECRET, 'NEXT_PUBLIC_SITE_URL': origin,
       'SITE_PROFILE_SLUG': 'studio-created'}
frontend = Path(__file__).resolve().parents[2] / 'frontend'
process = subprocess.Popen(
    ['npm', 'run', 'start', '--', '-p', str(port)], cwd=frontend, env=env,
    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, start_new_session=True,
)
stored = {}


def request(path, method='GET', body=None, headers=None):
    values = {'Cookie': '; '.join(f'{k}={v}' for k, v in stored.items()), **(headers or {})}
    if body is not None:
        values['Content-Type'] = 'application/json'
    req = urllib.request.Request(origin + path, method=method, headers=values,
                                 data=json.dumps(body).encode() if body is not None else None)
    try:
        result = urllib.request.urlopen(req, timeout=8)
    except urllib.error.HTTPError as error:
        result = error
    for value in result.headers.get_all('Set-Cookie', []):
        parsed = SimpleCookie()
        parsed.load(value)
        for key, morsel in parsed.items():
            # SimpleCookie treats advisory attributes such as Priority as a
            # separate item; only application cookie names belong in the jar.
            if key not in ('admin_access', 'admin_refresh', 'admin_csrf'):
                continue
            stored[key] = morsel.value
            if morsel.value:
                assert morsel['httponly'] and morsel['samesite'].lower() == 'lax'
                assert morsel['secure']
    return result.status, result.headers, json.loads(result.read() or b'{}')


def preview_html():
    cookie = '; '.join(f'{k}={v}' for k, v in stored.items())
    req = urllib.request.Request(origin + f'/admin/preview/{preview.pk}', headers={'Cookie': cookie})
    with urllib.request.urlopen(req, timeout=8) as result:
        return result.read().decode()


def upload_media(headers):
    image = io.BytesIO()
    Image.new('RGB', (4, 4), 'red').save(image, format='PNG')
    boundary = 'isolated-test-boundary'
    body = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="alt"\r\n\r\nTest image\r\n'.encode()
        + f'--{boundary}\r\nContent-Disposition: form-data; name="visibility"\r\n\r\nprivate\r\n'.encode()
        + f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="test.png"\r\n'
          'Content-Type: image/png\r\n\r\n'.encode()
        + image.getvalue() + f'\r\n--{boundary}--\r\n'.encode()
    )
    cookie = '; '.join(f'{k}={v}' for k, v in stored.items())
    req = urllib.request.Request(origin + '/api/media', method='POST', data=body, headers={
        'Cookie': cookie, 'Content-Type': f'multipart/form-data; boundary={boundary}', **headers,
    })
    try:
        result = urllib.request.urlopen(req, timeout=8)
    except urllib.error.HTTPError as error:
        result = error
    return result.status, json.loads(result.read())


try:
    for line in process.stdout:
        if 'Ready' in line:
            break
    else:
        raise RuntimeError('Next.js did not start')
    assert 'Isolated preview marker' not in preview_html()
    status, headers, data = request('/api/admin/csrf')
    assert status == 200 and 'no-store' in headers['Cache-Control']
    assert request('/api/studio/overview')[0] == 401
    csrf = data['token']
    payload = {'username': 'test-admin', 'password': 'test-password'}
    assert request('/api/admin/login', 'POST', payload, {'Origin': origin})[0] == 403
    assert request('/api/admin/login', 'POST', payload, {'Origin': 'https://evil.example', 'X-CSRF-Token': csrf})[0] == 403
    status, headers, data = request('/api/admin/login', 'POST', payload, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 200 and data == {'ok': True}
    assert stored.get('admin_access') and stored.get('admin_refresh')
    status, headers, data = request('/api/admin/me')
    assert status == 200 and data == {'username': 'test-admin'} and 'no-store' in headers['Cache-Control']
    assert 'Isolated preview marker' in preview_html()
    status, headers, overview = request('/api/studio/overview')
    assert status == 200 and overview['counts']['profiles']['draft'] == 1 and 'no-store' in headers['Cache-Control']
    profile_payload = {'slug': 'studio-created', 'display_name': 'Isolated draft'}
    assert request('/api/studio/profiles', 'POST', profile_payload, {'Origin': origin})[0] == 403
    status, _, created = request('/api/studio/profiles', 'POST', profile_payload, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 201 and created['status'] == 'draft'
    update = {'expected_revision': 1, 'headline': 'Isolated update'}
    status, _, updated = request(f"/api/studio/profiles/{created['id']}", 'PATCH', update, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 200 and updated['revision'] == 2
    assert request(f"/api/studio/profiles/{created['id']}", 'PATCH', update, {'Origin': origin, 'X-CSRF-Token': csrf})[0] == 409
    assert request('/api/studio/profiles?search=studio-created')[2]['count'] == 1
    publication = {'expected_revision': 2, 'status': 'published', 'approved': True, 'publish_at': '2020-01-01T00:00:00Z'}
    assert request(f"/api/studio/profiles/{created['id']}", 'PATCH', publication, {'Origin': origin, 'X-CSRF-Token': csrf})[0] == 200
    site_settings = {'expected_revision': None, 'status': 'published', 'approved': True,
                     'publish_at': '2020-01-01T00:00:00Z', 'show_social_links': False, 'show_resume': True}
    assert request(f"/api/studio/profiles/{created['id']}?operation=settings", 'POST', site_settings,
                   {'Origin': origin, 'X-CSRF-Token': csrf})[0] == 200
    section = {'profile': created['id'], 'kind': 'milestone', 'slug': 'fixture-year', 'title': 'Fixture milestone',
               'date_precision': 'year', 'year': 2020, 'is_private': False, 'source_note': 'private fixture note',
               'status': 'published', 'approved': True, 'publish_at': '2020-01-01T00:00:00Z'}
    assert request('/api/studio/identity', 'POST', section, {'Origin': origin, 'X-CSRF-Token': csrf})[0] == 201
    public = json.load(urllib.request.urlopen(f'http://127.0.0.1:{django_server.server_port}/api/v1/public/identity/studio-created'))
    assert public['sections'][0]['year'] == 2020 and public['sections'][0]['month'] is None
    assert 'private fixture note' not in json.dumps(public)
    published_career = {'status': 'published', 'approved': True, 'publish_at': '2020-01-01T00:00:00Z'}
    status, _, organization = request('/api/studio/career-organizations', 'POST', {
        'profile': created['id'], 'name': 'Fixture issuer', 'slug': 'fixture-issuer', **published_career,
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 201
    status, _, role = request('/api/studio/career-experiences', 'POST', {
        'profile': created['id'], 'slug': 'fixture-role', 'role': 'Implementation lead',
        'organization': organization['id'], 'organization_name': 'Ajobabalaje', 'summary': 'PRIVATE IMPLEMENTATION DETAIL',
        'is_confidential': True, 'confidential_note': 'PRIVATE SOURCE NOTE', 'start_precision': 'year',
        'start_year': 2019, 'is_current': True, **published_career,
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 201
    status, _, group = request('/api/studio/career-skill-groups', 'POST', {
        'profile': created['id'], 'name': 'Engineering', 'slug': 'engineering', **published_career,
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 201
    status, _, skill = request('/api/studio/career-skills', 'POST', {
        'profile': created['id'], 'group': group['id'], 'name': 'Django', 'slug': 'django', **published_career,
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 201
    status, _, certificate = request('/api/studio/career-credentials', 'POST', {
        'profile': created['id'], 'title': 'Fixture certificate', 'slug': 'fixture-certificate',
        'issuer_name': 'Fixture issuer', 'issued_precision': 'year', 'issued_year': 2021,
        'verification_status': 'verified', 'verified_url': 'https://example.com/verify',
        'skills': [skill['id']], **published_career,
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 201
    career = json.load(urllib.request.urlopen(f'http://127.0.0.1:{django_server.server_port}/api/v1/public/career/studio-created'))
    assert career['experiences'][0]['is_redacted'] and career['experiences'][0]['role'] == 'Confidential experience'
    assert career['skill_groups'][0]['skills'][0]['name'] == 'Django'
    assert career['credentials'][0]['verified_url'] == 'https://example.com/verify'
    assert all(secret not in json.dumps(career) for secret in ('Ajobabalaje', 'PRIVATE IMPLEMENTATION DETAIL', 'PRIVATE SOURCE NOTE'))
    resume_page = urllib.request.urlopen(f'{origin}/resume').read().decode()
    assert 'Details withheld' in resume_page and 'Ajobabalaje' not in resume_page and 'Print / save as PDF' in resume_page
    with urllib.request.urlopen(f'{origin}/api/resume/studio-created') as pdf:
        assert pdf.headers['Content-Type'] == 'application/pdf' and pdf.read().startswith(b'%PDF')
    status, _, technology = request('/api/studio/portfolio-technologies', 'POST', {
        'profile': created['id'], 'name': 'Fixture stack', 'slug': 'fixture-stack', 'position': 0, **published_career,
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 201
    portfolio_payload = {
        'profile': created['id'], 'title': 'Fixture case study', 'slug': 'fixture-case-study',
        'category': 'Platform', 'summary': 'Fixture summary.', 'role': 'Engineer',
        'start_precision': 'year', 'start_year': 2024, 'featured': True, 'featured_order': 1,
        'technologies': [technology['id']], 'problem': 'Fixture problem', 'solution': 'Fixture solution',
        'architecture': 'Fixture architecture', 'outcomes': 'Fixture outcome', 'lessons': 'Fixture lesson',
        'private_note': 'PRIVATE PORTFOLIO NOTE',
        'sections': [{'kind': 'architecture', 'slug': 'fixture-architecture', 'title': 'Fixture architecture section',
                      'body': 'Fixture section body.', 'position': 0, **published_career}],
        'metrics': [
            {'label': 'Latency', 'value': '120 ms', 'evidence_note': 'Fixture evidence.',
             'claim_approved': True, 'position': 0},
            {'label': 'Secret claim', 'value': '999 ms', 'evidence_note': '', 'claim_approved': False, 'position': 1},
        ],
        'links': [{'label': 'Repository', 'url': 'https://example.com/repository',
                   'kind': 'repository', 'is_public': True, 'position': 0}],
        'project_media': [], **published_career,
    }
    assert request('/api/studio/portfolio-projects', 'POST', portfolio_payload, {'Origin': origin})[0] == 403
    status, _, project = request('/api/studio/portfolio-projects', 'POST', portfolio_payload,
                                 {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 201 and project['revision'] == 1
    public_portfolio = json.load(urllib.request.urlopen(
        f'http://127.0.0.1:{django_server.server_port}/api/v1/public/portfolio/fixture-case-study'))
    assert public_portfolio['title'] == 'Fixture case study'
    assert all(secret not in json.dumps(public_portfolio) for secret in ('PRIVATE PORTFOLIO NOTE', 'Secret claim'))
    assert len(public_portfolio['metrics']) == 1 and public_portfolio['links'][0]['label'] == 'Repository'
    portfolio_page = urllib.request.urlopen(f'{origin}/portfolio').read().decode()
    assert 'Fixture case study' in portfolio_page and 'PRIVATE PORTFOLIO NOTE' not in portfolio_page
    case_page = urllib.request.urlopen(f'{origin}/portfolio/fixture-case-study').read().decode()
    assert 'Fixture architecture section' in case_page and '120 ms' in case_page
    assert all(secret not in case_page for secret in ('PRIVATE PORTFOLIO NOTE', 'Secret claim'))
    status, headers, preview_portfolio = request(f"/api/studio/portfolio/projects/{project['id']}/preview")
    assert status == 200 and 'no-store' in headers['Cache-Control']
    assert preview_portfolio['title'] == 'Fixture case study' and 'PRIVATE PORTFOLIO NOTE' not in json.dumps(preview_portfolio)

    status, _, article_category = request('/api/studio/writing-categories', 'POST', {
        'profile': created['id'], 'name': 'Fixture category', 'slug': 'fixture-category',
        'position': 0, **published_career,
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 201
    status, _, article_tag = request('/api/studio/writing-tags', 'POST', {
        'profile': created['id'], 'name': 'Fixture tag', 'slug': 'fixture-tag',
        'position': 0, **published_career,
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 201
    article_body = {'type': 'doc', 'content': [
        {'type': 'heading', 'attrs': {'level': 2}, 'content': [{'type': 'text', 'text': 'Fixture heading'}]},
        {'type': 'paragraph', 'content': [{'type': 'text', 'text': 'Fixture article body <script>alert(1)</script>',
                                           'marks': [{'type': 'link', 'attrs': {'href': 'https://example.com/source'}}]}]},
    ]}
    article_payload = {
        'profile': created['id'], 'title': 'Fixture article', 'slug': 'fixture-article',
        'subtitle': 'Fixture subtitle', 'excerpt': 'Fixture article excerpt.',
        'category': article_category['id'], 'tags': [article_tag['id']], 'body': article_body,
        'body_schema_version': 1, 'featured': True, 'featured_order': 1,
        'private_note': 'PRIVATE WRITING NOTE',
        'references': [
            {'label': 'Public source', 'url': 'https://example.com/source', 'kind': 'source',
             'note': 'Fixture reference note', 'is_public': True, 'position': 0},
            {'label': 'Private source', 'url': 'https://example.com/private', 'kind': 'other',
             'note': 'PRIVATE REFERENCE NOTE', 'is_public': False, 'position': 1},
        ],
        **published_career,
    }
    assert request('/api/studio/writing-articles', 'POST', article_payload, {'Origin': origin})[0] == 403
    status, _, article = request('/api/studio/writing-articles', 'POST', article_payload,
                                 {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 201 and article['revision'] == 1
    assert request('/api/studio/writing-articles', 'POST', {**article_payload, 'slug': 'malicious-article',
        'body': {'type': 'doc', 'content': [{'type': 'script', 'content': []}]}},
        {'Origin': origin, 'X-CSRF-Token': csrf})[0] == 400
    rich_body = {'type': 'doc', 'content': [
        {'type': 'heading', 'attrs': {'level': 3}, 'content': [{'type': 'text', 'text': 'Workflow heading'}]},
        {'type': 'paragraph', 'content': [
            {'type': 'text', 'text': 'Underlined ', 'marks': [{'type': 'underline'}]},
            {'type': 'text', 'text': 'body <script>alert(1)</script>'},
        ]},
        {'type': 'taskList', 'content': [{'type': 'taskItem', 'attrs': {'checked': True},
                                          'content': [{'type': 'paragraph', 'content': [{'type': 'text', 'text': 'Done'}]}]}]},
        {'type': 'table', 'content': [{'type': 'tableRow', 'content': [
            {'type': 'tableHeader', 'content': [{'type': 'paragraph', 'content': [{'type': 'text', 'text': 'Column'}]}]},
        ]}]},
        {'type': 'image', 'attrs': {'src': 'javascript:alert(1)', 'assetId': inline_asset.pk, 'alt': 'Inline fixture'}},
        {'type': 'attachment', 'attrs': {'href': 'javascript:alert(1)', 'assetId': inline_asset.pk, 'label': 'Fixture file'}},
        {'type': 'youtubeVideo', 'attrs': {'videoId': 'dQw4w9WgXcQ', 'caption': 'Fixture video'}},
    ]}
    draft_article = {**article_payload, 'title': 'Fixture draft article', 'slug': 'fixture-draft-article',
                     'status': 'draft', 'approved': False, 'publish_at': None, 'body': rich_body}
    status, _, draft = request('/api/studio/writing-articles', 'POST', draft_article,
                               {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 201 and draft['revision'] == 1
    writing = json.load(urllib.request.urlopen(f'http://127.0.0.1:{django_server.server_port}/api/v1/public/writing'))
    assert [item['slug'] for item in writing['articles']] == ['fixture-article']
    assert [item['slug'] for item in writing['categories']] == ['fixture-category']
    assert [item['slug'] for item in writing['tags']] == ['fixture-tag']
    assert 'writing' in writing['navigation']
    assert all(secret not in json.dumps(writing) for secret in ('PRIVATE WRITING NOTE', 'PRIVATE REFERENCE NOTE'))
    filtered_writing = json.load(urllib.request.urlopen(
        f'http://127.0.0.1:{django_server.server_port}/api/v1/public/writing?tag=fixture-tag&search=fixture'))
    assert [item['slug'] for item in filtered_writing['articles']] == ['fixture-article']
    published_article = json.load(urllib.request.urlopen(
        f'http://127.0.0.1:{django_server.server_port}/api/v1/public/writing/fixture-article'))
    assert published_article['headings'][0]['text'] == 'Fixture heading'
    assert published_article['reading_time'] == 1
    assert '&lt;script&gt;' in published_article['safe_html'] and '<script>' not in published_article['safe_html']
    assert published_article['references'][0]['label'] == 'Public source' and len(published_article['references']) == 1
    writing_page = urllib.request.urlopen(f'{origin}/writing').read().decode()
    assert 'Fixture article' in writing_page and 'PRIVATE WRITING NOTE' not in writing_page
    status, _, writing_list = request('/api/studio/writing-articles?profile=' + str(created['id']) +
                                      '&status=published&category=fixture-category&tag=fixture-tag&sort=title')
    assert status == 200 and writing_list['count'] == 1 and 'PRIVATE WRITING NOTE' in json.dumps(writing_list)
    status, headers, article_preview = request(f"/api/studio/writing/articles/{article['id']}/preview")
    assert status == 200 and 'no-store' in headers['Cache-Control']
    assert article_preview['title'] == 'Fixture article' and 'PRIVATE WRITING NOTE' not in json.dumps(article_preview)

    workflow_path = f"/api/studio/writing/articles/{draft['id']}"
    assert request(f"{workflow_path}/autosave", 'POST', {'expected_revision': 1})[0] == 403
    unsaved_preview = {**draft_article, 'title': 'Unsaved workflow title', 'body': rich_body}
    status, headers, preview_payload = request(f"{workflow_path}/preview", 'POST', unsaved_preview,
                                               {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 200 and 'no-store' in headers['Cache-Control']
    assert 'noindex' in headers['X-Robots-Tag'] and headers['Referrer-Policy'] == 'no-referrer'
    assert preview_payload['title'] == 'Unsaved workflow title'
    assert '<u>Underlined </u>' in preview_payload['safe_html'] and '<table>' in preview_payload['safe_html']
    assert 'youtube-nocookie.com/embed/dQw4w9WgXcQ' in preview_payload['safe_html']
    assert '&lt;script&gt;alert(1)&lt;/script&gt;' in preview_payload['safe_html']
    assert 'javascript:' not in json.dumps(preview_payload) and 'PRIVATE REFERENCE NOTE' not in json.dumps(preview_payload)
    assert 'res.cloudinary.com/test-cloud' in preview_payload['safe_html']
    assert request(f"/api/studio/writing-articles/{draft['id']}")[2]['title'] == 'Fixture draft article'

    status, _, autosaved = request(f"{workflow_path}/autosave", 'POST', {
        'expected_revision': draft['revision'], 'title': 'Autosaved workflow title', 'body': rich_body,
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 200 and autosaved['revision'] == 2
    assert '<u>Underlined </u>' in autosaved['safe_html'] and '<table>' in autosaved['safe_html']
    assert 'data-checked="true"' in autosaved['safe_html']
    assert 'javascript:' not in json.dumps(autosaved) and 'res.cloudinary.com/test-cloud' in json.dumps(autosaved)
    assert request(f"{workflow_path}/autosave", 'POST', {
        'expected_revision': draft['revision'], 'title': 'Stale title',
    }, {'Origin': origin, 'X-CSRF-Token': csrf})[0] == 409
    status, _, revision_list = request(f"{workflow_path}/revisions")
    assert status == 200 and [item['event'] for item in revision_list['results']][:2] == ['autosaved', 'created']
    restored = request(f"{workflow_path}/restore", 'POST', {
        'expected_revision': autosaved['revision'], 'revision_id': revision_list['results'][-1]['id'],
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert restored[0] == 200 and restored[2]['title'] == 'Fixture draft article'
    assert restored[2]['status'] == 'draft' and restored[2]['revision'] == 3

    future = '2099-01-01T00:00:00Z'
    scheduled = request(f"{workflow_path}/publish", 'POST', {
        'expected_revision': restored[2]['revision'], 'title': 'Scheduled workflow article', 'publish_at': future,
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert scheduled[0] == 200 and scheduled[2]['publish_at'] == future
    scheduled_url = f'http://127.0.0.1:{django_server.server_port}/api/v1/public/writing/fixture-draft-article'
    try:
        urllib.request.urlopen(scheduled_url, timeout=8)
        raise AssertionError('Future-dated article became public early')
    except urllib.error.HTTPError as error:
        assert error.code == 404
    published = request(f"{workflow_path}/publish", 'POST', {
        'expected_revision': scheduled[2]['revision'], 'publish_at': '2020-01-01T00:00:00Z',
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert published[0] == 200 and json.load(urllib.request.urlopen(scheduled_url))['title'] == 'Scheduled workflow article'
    back_to_draft = request(f"{workflow_path}/draft", 'POST', {
        'expected_revision': published[2]['revision'], 'title': 'Back to draft',
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert back_to_draft[0] == 200 and back_to_draft[2]['approved'] is False
    try:
        urllib.request.urlopen(scheduled_url, timeout=8)
        raise AssertionError('Draft article became public')
    except urllib.error.HTTPError as error:
        assert error.code == 404

    django_server.shutdown()
    django_server.server_close()
    status, headers, offline = request(f"{workflow_path}/preview")
    assert status == 503 and 'no-store' in headers['Cache-Control'] and offline['error'] == 'Studio unavailable.'
    django_server = make_server('127.0.0.1', django_server.server_port, get_wsgi_application(), handler_class=QuietWSGI)
    threading.Thread(target=django_server.serve_forever, daemon=True).start()

    renamed = request(f"/api/studio/writing-articles/{article['id']}", 'PATCH',
                      {'expected_revision': article['revision'], 'slug': 'fixture-article-renamed'},
                      {'Origin': origin, 'X-CSRF-Token': csrf})
    assert renamed[0] == 200 and renamed[2]['revision'] == 2
    assert urllib.request.urlopen(
        f'http://127.0.0.1:{django_server.server_port}/api/v1/public/writing/fixture-article-renamed').status == 200
    assert request(f"/api/studio/writing-articles/{article['id']}", 'DELETE',
                   {'expected_revision': renamed[2]['revision']},
                   {'Origin': origin, 'X-CSRF-Token': csrf})[0] == 204
    assert json.load(urllib.request.urlopen(
        f'http://127.0.0.1:{django_server.server_port}/api/v1/public/writing'))['article_count'] == 0
    import_entries = [{'title': f'Import {index}', 'slug': f'import-{index}', 'issuer_name': 'Fixture issuer',
                       'issued': {'precision': 'year', 'year': 2020}} for index in range(19)]
    status, _, imported = request('/api/studio/career/import', 'POST', {
        'profile': created['id'], 'credentials': import_entries, 'dry_run': True,
    }, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 200 and imported == {'created': 19, 'skipped': 0, 'dry_run': True}
    assert upload_media({'Origin': origin})[0] == 403
    with patch('core.media_services.cloudinary.uploader.upload') as upload, \
            patch('core.media_services.cloudinary.uploader.destroy', return_value={'result': 'ok'}):
        upload.side_effect = lambda file, **kwargs: {
            'public_id': kwargs['public_id'], 'resource_type': 'image', 'type': kwargs['type'],
        }
        status, asset = upload_media({'Origin': origin, 'X-CSRF-Token': csrf})
        assert status == 201 and asset['visibility'] == 'private' and asset['url'] is None
        status, headers, listing = request('/api/media')
        assert status == 200 and listing['results'][0]['id'] == asset['id'] and 'no-store' in headers['Cache-Control']
        assert request(f"/api/media/{asset['id']}", 'DELETE', None,
                       {'Origin': origin, 'X-CSRF-Token': csrf})[0] == 204
    first = stored.copy()
    stored.clear()
    csrf2 = request('/api/admin/csrf')[2]['token']
    other = {'username': 'other-admin', 'password': 'test-password'}
    assert request('/api/admin/login', 'POST', other, {'Origin': origin, 'X-CSRF-Token': csrf2})[0] == 200
    assert request('/api/admin/me')[2] == {'username': 'other-admin'}
    stored.clear()
    stored.update(first)
    assert request('/api/admin/me')[2] == {'username': 'test-admin'}
    from core.totp import current_code

    assert request('/api/admin/security')[2]['two_factor_enabled'] is False
    assert request('/api/admin/security', 'POST', {'action': 'unknown'},
                   {'Origin': origin, 'X-CSRF-Token': csrf})[0] == 400
    assert request('/api/admin/security', 'POST', {'action': 'setup', 'password': 'test-password'},
                   {'Origin': origin})[0] == 403
    assert request('/api/admin/security', 'POST', {'action': 'setup', 'password': 'wrong'},
                   {'Origin': origin, 'X-CSRF-Token': csrf})[0] in (401, 403)
    status, _, provision = request('/api/admin/security', 'POST', {'action': 'setup', 'password': 'test-password'},
                                   {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 200 and len(provision['recovery_codes']) == 10
    assert request('/api/admin/security', 'POST', {'action': 'enable', 'code': '000000'},
                   {'Origin': origin, 'X-CSRF-Token': csrf})[0] in (401, 403)
    assert request('/api/admin/security', 'POST', {'action': 'enable', 'code': current_code(provision['secret'])},
                   {'Origin': origin, 'X-CSRF-Token': csrf})[0] == 200
    assert request('/api/admin/security')[2]['two_factor_enabled'] is True
    stored.pop('admin_access')
    stored.pop('admin_refresh')
    second_step = {'username': 'test-admin', 'password': 'test-password'}
    status, _, data = request('/api/admin/login', 'POST', second_step,
                              {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 200 and data == {'two_factor_required': True}
    wrong_code = {**second_step, 'code': '000000'}
    assert request('/api/admin/login', 'POST', wrong_code, {'Origin': origin, 'X-CSRF-Token': csrf})[0] == 401
    right_code = {**second_step, 'code': current_code(provision['secret'])}
    status, _, data = request('/api/admin/login', 'POST', right_code, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 200 and data == {'ok': True}
    stored.pop('admin_access')
    status, _, data = request('/api/admin/logout', 'POST', {}, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 200 and data == {'ok': True}
    assert request('/api/admin/me')[0] == 401
    print('BFF origin, CSRF, login, 2FA challenge/code forwarding, profile/settings/identity/career/portfolio/writing publication, confidential redaction, rich-text studio workflow (draft/autosave/publish/schedule/preview/revisions/restore), conflict, offline degradation, rich-text safety, PDF, import validation, mocked media, session security and logout: passed.')
finally:
    os.killpg(process.pid, signal.SIGTERM)
    process.wait(timeout=10)
    django_server.shutdown()
    temp.cleanup()
