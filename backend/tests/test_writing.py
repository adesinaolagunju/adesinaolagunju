import json
from datetime import timedelta

from tests.helpers import publish_site_settings
from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from core.authentication import issue_token
from core.content_services import create_profile
from core.models import (AdminSession, Article, ArticleRevision, Category, ContentAudit, MediaAsset, MediaUsage,
                         SiteSettings, Tag)


def paragraph(text, marks=None):
    node = {'type': 'text', 'text': text}
    if marks:
        node['marks'] = marks
    return {'type': 'paragraph', 'content': [node]}


@override_settings(ALLOWED_HOSTS=['testserver'], CLOUDINARY_CLOUD_NAME='test-cloud', CLOUDINARY_API_KEY='test-key',
                   CLOUDINARY_API_SECRET='test-secret')
class WritingTests(TestCase):
    def setUp(self):
        self.owner = get_user_model().objects.create_superuser(username='owner', password='test-password')
        self.now = timezone.now()
        self.profile = create_profile(actor=self.owner, slug='profile', display_name='Profile',
                                      status='published', publish_at=self.now - timedelta(days=1))
        self.site_settings = publish_site_settings(
            owner=self.owner, profile=self.profile, status='published',
            publish_at=self.now - timedelta(days=1),
        )
        session = AdminSession.objects.create(user=self.owner, expires_at=self.now + timedelta(days=1))
        self.headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                        'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.admin_path = '/api/v1/admin/writing'
        self.public_path = '/api/v1/public/articles'
        self.published = {'status': 'published',
                          'publish_at': (self.now - timedelta(hours=1)).isoformat()}

    def asset(self, letter, visibility='public'):
        return MediaAsset.objects.create(
            owner=self.owner, public_id='personal-brand/media/' + letter * 32, resource_type='image',
            width=1200, height=800, format='png', size=100, alt='Isolated fixture image',
            caption='Isolated fixture caption', credit='Isolated fixture source', visibility=visibility,
            checksum=letter * 64, upload_status='ready',
        )

    def category(self, name, slug, published=True):
        data = {'profile': self.profile.pk, 'name': name, 'slug': slug, 'position': 0}
        if published:
            data.update(self.published)
        response = self.client.post(f'{self.admin_path}/categories', data,
                                    content_type='application/json', **self.headers)
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()

    def tag(self, name, slug, published=True):
        data = {'profile': self.profile.pk, 'name': name, 'slug': slug, 'position': 0}
        if published:
            data.update(self.published)
        response = self.client.post(f'{self.admin_path}/tags', data,
                                    content_type='application/json', **self.headers)
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()

    def article(self, slug, *, title=None, category=None, tags=None, published=True, body=None, **extra):
        category_id = category['id'] if category else Category.objects.filter(
            profile=self.profile, slug='general').values_list('id', flat=True).first()
        if not category_id:
            category_id = self.category('General', 'general')['id']
        data = {
            'profile': self.profile.pk, 'title': title or slug.replace('-', ' ').title(), 'slug': slug,
            'subtitle': 'Illustrative subtitle', 'excerpt': f'Illustrative excerpt for {slug}.',
            'category': category_id,
            'tags': [tag['id'] for tag in (tags or [])],
            'body': body or {'type': 'doc', 'content': [paragraph(f'Illustrative body for {slug}.')]},
            'body_schema_version': 1, 'references': [], 'status': 'draft',
            'featured': False, 'featured_order': 0,
        }
        if published:
            data.update(self.published)
        data.update(extra)
        response = self.client.post(f'{self.admin_path}/articles', data,
                                    content_type='application/json', **self.headers)
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()

    def test_taxonomy_filters_navigation_and_published_timestamps(self):
        history = self.category('History', 'history')
        technology = self.category('Technology', 'technology')
        tag = self.tag('Essay', 'essay')
        self.tag('Draft tag', 'draft-tag', published=False)
        self.article('heritage', title='Heritage essay', category=history, tags=[tag], featured=True,
                     featured_order=1)
        self.article('systems', title='Systems essay', category=technology)
        self.article('unpublished', published=False, category=history, private_note='INTERNAL ONLY')

        listing = self.client.get(f'{self.public_path}/index').json()
        self.assertEqual([item['slug'] for item in listing['results']], ['heritage', 'systems'])
        self.assertEqual([item['slug'] for item in listing['topics']], ['history', 'technology'])
        self.assertEqual([item['slug'] for item in listing['tags']], ['essay'])
        self.assertNotIn('INTERNAL ONLY', json.dumps(listing))
        self.assertEqual(listing['results'][0]['published_at'],
                         (self.now - timedelta(hours=1)).isoformat().replace('+00:00', 'Z'))

        by_category = self.client.get(self.public_path, {'category': 'history'}).json()
        self.assertEqual([item['slug'] for item in by_category['results']], ['heritage'])
        by_tag = self.client.get(self.public_path, {'tag': 'essay'}).json()
        self.assertEqual([item['slug'] for item in by_tag['results']], ['heritage'])
        searched = self.client.get(self.public_path, {'search': 'systems'}).json()
        self.assertEqual([item['slug'] for item in searched['results']], ['systems'])
        self.assertEqual(self.client.get(f'{self.public_path}/taxonomy').status_code, 404)
        site = self.client.get('/api/v1/public/site-settings/profile').json()
        self.assertIn('insights', site['navigation'])

    def test_rich_text_derives_safe_html_text_time_and_headings(self):
        body = {'type': 'doc', 'content': [
            {'type': 'heading', 'attrs': {'level': 2}, 'content': [{'type': 'text', 'text': 'A clear heading'}]},
            {
                'type': 'paragraph', 'content': [
                    {'type': 'text', 'text': 'Public analysis with ', 'marks': [{'type': 'bold'}]},
                    {'type': 'text', 'text': 'a safe link', 'marks': [
                        {'type': 'link', 'attrs': {'href': 'https://example.com/source'}}]},
                    {'type': 'text', 'text': ' and <script>alert(1)</script> escaped text.'},
                ]},
            {'type': 'bulletList', 'content': [
                {'type': 'listItem', 'content': [paragraph('First point')]},
                {'type': 'listItem', 'content': [paragraph('Second point')]},
            ]},
            {'type': 'codeBlock', 'attrs': {'language': 'python'}, 'content': [
                {'type': 'text', 'text': 'print("isolated")'}]},
        ]}
        item = self.article('safe-output', body=body)
        detail = self.client.get(f'{self.public_path}/safe-output').json()
        self.assertIn('<h2 id="a-clear-heading">A clear heading</h2>', detail['safe_html'])
        self.assertIn('<strong>Public analysis with </strong>', detail['safe_html'])
        self.assertIn('rel="noopener noreferrer"', detail['safe_html'])
        self.assertIn('&lt;script&gt;alert(1)&lt;/script&gt;', detail['safe_html'])
        self.assertNotIn('<script>', detail['safe_html'])
        self.assertIn('<ul><li><p>First point</p></li>', detail['safe_html'])
        self.assertIn('<pre><code class="language-python">', detail['safe_html'])
        self.assertIn('Public analysis with a safe link', detail['plain_text'])
        self.assertEqual(detail['headings'], [{'level': 2, 'text': 'A clear heading', 'id': 'a-clear-heading'}])
        self.assertEqual(detail['reading_time'], 1)
        self.assertEqual(detail['body_schema_version'], 1)
        self.assertEqual(Article.objects.get(pk=item['id']).safe_html, detail['safe_html'])

    def test_malicious_content_and_invalid_links_are_rejected(self):
        base = {'profile': self.profile.pk, 'title': 'Invalid content', 'slug': 'invalid-content',
                'category': self.category('General', 'general')['id']}
        cases = [
            {'body': {'type': 'doc', 'content': [{'type': 'script', 'content': []}]}},
            {'body': {'type': 'doc', 'content': [{'type': 'paragraph', 'content': [
                {'type': 'heading', 'attrs': {'level': 2}, 'content': [{'type': 'text', 'text': 'Nested'}]}]}]}},
            {'body': {'type': 'doc', 'content': []}, 'body_schema_version': 999},
            {'body': {'type': 'doc', 'content': [paragraph('Link', [
                {'type': 'link', 'attrs': {'href': 'javascript:alert(1)'}}])]}},
            {'body': {'type': 'doc', 'content': [paragraph('x' * 5001)]}},
            {'body': {'type': 'doc', 'content': [{'type': 'horizontalRule'}] * 501}},
            {'canonical_url': 'javascript:alert(1)'},
            {'references': [{'label': 'Unsafe', 'url': 'javascript:alert(1)', 'is_public': True}]},
        ]
        for index, extra in enumerate(cases):
            response = self.client.post(f'{self.admin_path}/articles', {**base, 'slug': f'invalid-{index}', **extra},
                                        content_type='application/json', **self.headers)
            self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(Article.objects.count(), 0)

    def test_revisions_slug_changes_and_draft_isolation(self):
        private_asset = self.asset('b', visibility='private')
        item = self.article('private-draft', published=False, private_note='INTERNAL ONLY',
                            cover_asset_id=private_asset.pk, references=[
                                {'label': 'Private note', 'url': 'https://example.com/private', 'is_public': False}])
        self.assertNotIn('INTERNAL ONLY', json.dumps(self.client.get(f'{self.public_path}/index').json()))
        self.assertEqual(self.client.get(f'{self.public_path}/private-draft').status_code, 404)
        self.assertEqual(self.client.get('/api/v1/public/writing').status_code, 404)
        preview = self.client.get(f'{self.admin_path}/articles/{item["id"]}/preview', **self.headers).json()
        self.assertNotIn('INTERNAL ONLY', json.dumps(preview))
        self.assertEqual(preview['references'], [])
        self.assertIsNone(preview['cover'])

        stale = self.client.patch(f'{self.admin_path}/articles/{item["id"]}',
                                  {'expected_revision': 999, 'title': 'Stale'},
                                  content_type='application/json', **self.headers)
        self.assertEqual(stale.status_code, 409)
        updated = self.client.patch(f'{self.admin_path}/articles/{item["id"]}',
                                    {'expected_revision': item['revision'], 'title': 'Renamed',
                                     'slug': 'private-renamed'},
                                    content_type='application/json', **self.headers)
        self.assertEqual(updated.status_code, 200, updated.content)
        self.assertEqual(updated.json()['revision'], item['revision'] + 1)
        self.assertEqual([revision['slug'] for revision in ArticleRevision.objects.filter(article_id=item['id'])
                          .order_by('revision').values('slug')], ['private-draft', 'private-renamed'])
        self.assertTrue(ContentAudit.objects.filter(entity_type='article', entity_id=item['id']).exists())

        blocked = self.client.patch(f'{self.admin_path}/articles/{item["id"]}',
                                    {'expected_revision': updated.json()['revision'], **self.published},
                                    content_type='application/json', **self.headers)
        self.assertEqual(blocked.status_code, 400, blocked.content)
        publish = self.client.patch(f'{self.admin_path}/articles/{item["id"]}',
                                    {'expected_revision': updated.json()['revision'], 'cover_asset_id': None,
                                     **self.published},
                                    content_type='application/json', **self.headers)
        self.assertEqual(publish.status_code, 200, publish.content)
        public_detail = self.client.get(f'{self.public_path}/private-renamed')
        self.assertEqual(public_detail.status_code, 200)
        self.assertNotIn('INTERNAL ONLY', json.dumps(public_detail.json()))
        self.assertIsNone(public_detail.json()['cover'])

        archived = self.client.delete(f'{self.admin_path}/articles/{item["id"]}',
                                      {'expected_revision': publish.json()['revision']},
                                      content_type='application/json', **self.headers)
        self.assertEqual(archived.status_code, 204)
        self.assertEqual(self.client.get(f'{self.public_path}/private-renamed').status_code, 404)
        self.assertEqual(ArticleRevision.objects.filter(article_id=item['id'], event='archived').count(), 1)

    def test_admin_filters_sort_pagination_and_permissions(self):
        history = self.category('History', 'history')
        tag = self.tag('Essay', 'essay')
        self.article('one', category=history, tags=[tag], title='Alpha essay')
        self.article('two', title='Beta essay', published=False)
        self.article('three', title='Gamma essay')

        listing = self.client.get(f'{self.admin_path}/articles', {'profile': self.profile.pk, 'sort': 'title',
                                                                  'page_size': 2, 'page': 2}, **self.headers)
        self.assertEqual(listing.status_code, 200, listing.content)
        data = listing.json()
        self.assertEqual(data['count'], 3)
        self.assertEqual(data['pages'], 2)
        self.assertEqual([item['slug'] for item in data['results']], ['three'])
        self.assertEqual(self.client.get(f'{self.admin_path}/articles',
                                         {'status': 'draft', 'category': 'history'}, **self.headers).json()['count'], 0)
        self.assertEqual(self.client.get(f'{self.admin_path}/articles',
                                         {'tag': 'essay'}, **self.headers).json()['count'], 1)
        self.assertEqual(self.client.get(f'{self.admin_path}/articles',
                                         {'search': 'beta'}, **self.headers).json()['count'], 1)
        self.assertEqual(self.client.get(f'{self.admin_path}/articles',
                                         {'sort': 'unknown'}, **self.headers).status_code, 400)
        self.assertEqual(self.client.get(f'{self.admin_path}/articles').status_code, 403)
        viewer = get_user_model().objects.create_user(username='viewer', password='test-password')
        session = AdminSession.objects.create(user=viewer, expires_at=self.now + timedelta(days=1))
        headers = {'HTTP_X_INTERNAL_AUTH': settings.INTERNAL_AUTH_SECRET,
                   'HTTP_AUTHORIZATION': 'Bearer ' + issue_token(session, 'access')}
        self.assertEqual(self.client.get(f'{self.admin_path}/articles', **headers).status_code, 403)

    def test_cover_media_requires_ready_public_asset(self):
        public_asset = self.asset('a')
        private_asset = self.asset('c', visibility='private')
        rejected = self.client.post(f'{self.admin_path}/articles', {
            'profile': self.profile.pk, 'title': 'Private cover', 'slug': 'private-cover',
            'category': self.category('General', 'general')['id'], 'cover_asset_id': private_asset.pk,
            **self.published,
        }, content_type='application/json', **self.headers)
        self.assertEqual(rejected.status_code, 400, rejected.content)
        item = self.article('public-cover', cover_asset_id=public_asset.pk)
        self.assertTrue(MediaUsage.objects.filter(content_type='core.article', object_id=item['id'],
                                                  role='cover', asset=public_asset).exists())
        detail = self.client.get(f'{self.public_path}/public-cover').json()
        self.assertEqual(detail['cover']['alt'], 'Isolated fixture image')
        self.assertIn('res.cloudinary.com/test-cloud', detail['cover']['url'])

    def test_rich_studio_formatting_roundtrip_and_media_usage(self):
        asset = self.asset('a')
        body = {'type': 'doc', 'content': [
            {'type': 'heading', 'attrs': {'level': 2}, 'content': [{'type': 'text', 'text': 'Formats'}]},
            {'type': 'paragraph', 'content': [
                {'type': 'text', 'text': 'Bold ', 'marks': [{'type': 'bold'}]},
                {'type': 'text', 'text': 'underlined', 'marks': [{'type': 'underline'}]},
            ]},
            {'type': 'bulletList', 'content': [{'type': 'listItem', 'content': [paragraph('List item')]}]},
            {'type': 'taskList', 'content': [{'type': 'taskItem', 'attrs': {'checked': True},
                                             'content': [paragraph('Done')]}]},
            {'type': 'blockquote', 'content': [paragraph('Quoted')]},
            {'type': 'codeBlock', 'attrs': {'language': 'ts'}, 'content': [{'type': 'text', 'text': 'const x = 1;'}]},
            {'type': 'table', 'content': [
                {'type': 'tableRow', 'content': [
                    {'type': 'tableHeader', 'content': [paragraph('Column')]},
                    {'type': 'tableCell', 'content': [paragraph('Value')]},
                ]},
            ]},
            {'type': 'horizontalRule'},
            {'type': 'image', 'attrs': {'src': 'https://evil.example/fake.png', 'assetId': asset.pk,
                                        'alt': 'Fixture image', 'caption': 'Fixture caption', 'width': 400}},
            {'type': 'attachment', 'attrs': {'href': 'https://evil.example/fake-file', 'assetId': asset.pk,
                                             'label': 'Fixture file', 'size': 12}},
            {'type': 'youtubeVideo', 'attrs': {'videoId': 'dQw4w9WgXcQ', 'caption': 'Fixture video'}},
        ]}
        item = self.article('formatted', body=body)
        detail = self.client.get(f'{self.public_path}/formatted').json()
        self.assertIn('<u>underlined</u>', detail['safe_html'])
        self.assertIn('<ul class="task-list"><li data-checked="true">', detail['safe_html'])
        self.assertIn('<table><thead><tr><th>', detail['safe_html'])
        self.assertIn('<figure><img src="https://res.cloudinary.com/test-cloud/image/upload/', detail['safe_html'])
        self.assertIn('<figcaption>Fixture caption</figcaption>', detail['safe_html'])
        self.assertIn('class="article-attachment"', detail['safe_html'])
        self.assertIn('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', detail['safe_html'])
        self.assertNotIn('evil.example', json.dumps(detail))
        for label in ('Fixture image', 'Fixture file', 'Fixture video'):
            self.assertIn(label, detail['plain_text'])
        usage_roles = set(MediaUsage.objects.filter(content_type='core.article', object_id=item['id'])
                          .values_list('role', flat=True))
        self.assertEqual(usage_roles, {'body-image', 'body-attachment'})
        cleaned = self.client.post(f'{self.admin_path}/articles/{item["id"]}/autosave', {
            'expected_revision': item['revision'],
            'body': {'type': 'doc', 'content': [paragraph('Clean body.')]},
        }, content_type='application/json', **self.headers)
        self.assertEqual(cleaned.status_code, 200, cleaned.content)
        self.assertFalse(MediaUsage.objects.filter(content_type='core.article', object_id=item['id'],
                                                   role__in=['body-image', 'body-attachment']).exists())

    def test_rich_studio_rejects_executable_and_unbound_media(self):
        asset = self.asset('a')
        base = {'profile': self.profile.pk, 'title': 'Invalid rich content',
                'category': self.category('General', 'general')['id']}
        cases = [
            {'body': {'type': 'doc', 'content': [{'type': 'iframe', 'attrs': {'src': 'https://example.com'}}]}},
            {'body': {'type': 'doc', 'content': [{'type': 'youtubeVideo', 'attrs': {'videoId': 'bad id!'}}]}},
            {'body': {'type': 'doc', 'content': [{'type': 'image', 'attrs': {
                'src': 'https://example.com/x.png', 'alt': 'x'}}]}},
            {'body': {'type': 'doc', 'content': [paragraph('x', [{'type': 'script'}])]}},
        ]
        for index, extra in enumerate(cases):
            response = self.client.post(f'{self.admin_path}/articles',
                                        {**base, 'slug': f'rich-invalid-{index}', **extra},
                                        content_type='application/json', **self.headers)
            self.assertEqual(response.status_code, 400, response.content)
        self.assertEqual(Article.objects.count(), 0)
        replaced = self.client.post(f'{self.admin_path}/articles', {**base, 'slug': 'canonical-media', 'body': {
            'type': 'doc', 'content': [{'type': 'image', 'attrs': {
                'src': 'javascript:alert(1)', 'assetId': asset.pk, 'alt': 'x'}}],
        }}, content_type='application/json', **self.headers)
        self.assertEqual(replaced.status_code, 201, replaced.content)
        self.assertNotIn('javascript:', json.dumps(replaced.json()))
        self.assertIn('res.cloudinary.com/test-cloud', json.dumps(replaced.json()))
        replaced_attachment = self.client.post(f'{self.admin_path}/articles', {**base, 'slug': 'canonical-file',
            'body': {'type': 'doc', 'content': [{'type': 'attachment', 'attrs': {
                'href': 'javascript:alert(1)', 'assetId': asset.pk, 'label': 'x'}}]},
        }, content_type='application/json', **self.headers)
        self.assertEqual(replaced_attachment.status_code, 201, replaced_attachment.content)
        self.assertNotIn('javascript:', json.dumps(replaced_attachment.json()))
        self.assertIn('res.cloudinary.com/test-cloud', json.dumps(replaced_attachment.json()))

    def test_authenticated_unsaved_preview_is_noindex_and_redacted(self):
        item = self.article('preview-workflow', published=False)
        payload = {
            'title': 'Unsaved preview title',
            'private_note': 'INTERNAL ONLY',
            'body': {'type': 'doc', 'content': [paragraph('Preview <script>alert(1)</script> text')]},
            'references': [
                {'label': 'Public', 'url': 'https://example.com/public', 'is_public': True},
                {'label': 'Private', 'url': 'https://example.com/private', 'note': 'INTERNAL ONLY', 'is_public': False},
            ],
        }
        response = self.client.post(f'{self.admin_path}/articles/{item["id"]}/preview', payload,
                                    content_type='application/json', **self.headers)
        self.assertEqual(response.status_code, 200, response.content)
        self.assertIn('no-store', response['Cache-Control'])
        self.assertIn('noindex', response['X-Robots-Tag'])
        self.assertEqual(response['Referrer-Policy'], 'no-referrer')
        data = response.json()
        self.assertEqual(data['title'], 'Unsaved preview title')
        self.assertEqual(len(data['references']), 1)
        self.assertIn('&lt;script&gt;alert(1)&lt;/script&gt;', data['safe_html'])
        self.assertNotIn('INTERNAL ONLY', json.dumps(data))
        self.assertEqual(Article.objects.get(pk=item['id']).title, item['title'])

    def test_scheduled_visibility_publish_autosave_conflict_and_restore(self):
        future = (timezone.now() + timedelta(days=1)).isoformat()
        item = self.article('scheduled', published=False, status='published', publish_at=future)
        self.assertEqual(self.client.get(f'{self.public_path}/scheduled').status_code, 404)
        publish = self.client.post(f'{self.admin_path}/articles/{item["id"]}/publish', {
            'expected_revision': item['revision'], **self.published,
        }, content_type='application/json', **self.headers)
        self.assertEqual(publish.status_code, 200, publish.content)
        self.assertEqual(self.client.get(f'{self.public_path}/scheduled').status_code, 200)

        autosaved = self.client.post(f'{self.admin_path}/articles/{item["id"]}/autosave', {
            'expected_revision': publish.json()['revision'], 'title': 'Autosaved title',
            'body': {'type': 'doc', 'content': [paragraph('Autosaved body.')]},
        }, content_type='application/json', **self.headers)
        self.assertEqual(autosaved.status_code, 200, autosaved.content)
        self.assertEqual(autosaved.json()['revision'], publish.json()['revision'] + 1)
        stale = self.client.post(f'{self.admin_path}/articles/{item["id"]}/autosave', {
            'expected_revision': item['revision'], 'title': 'Stale title',
        }, content_type='application/json', **self.headers)
        self.assertEqual(stale.status_code, 409)
        revisions = self.client.get(f'{self.admin_path}/articles/{item["id"]}/revisions', **self.headers)
        self.assertEqual(revisions.status_code, 200, revisions.content)
        self.assertEqual([entry['event'] for entry in revisions.json()['results']][:3],
                         ['autosaved', 'published', 'created'])
        first = ArticleRevision.objects.filter(article_id=item['id'], revision=1).get()
        restored = self.client.post(f'{self.admin_path}/articles/{item["id"]}/restore', {
            'expected_revision': autosaved.json()['revision'], 'revision_id': first.pk,
        }, content_type='application/json', **self.headers)
        self.assertEqual(restored.status_code, 200, restored.content)
        self.assertEqual(restored.json()['title'], item['title'])
        self.assertEqual(restored.json()['status'], 'published')
        self.assertEqual(restored.json()['revision'], autosaved.json()['revision'] + 1)
        detail = self.client.get(f'{self.public_path}/scheduled').json()
        self.assertEqual(detail['title'], item['title'])
        self.assertEqual(ArticleRevision.objects.filter(article_id=item['id'], event='restored').count(), 1)

    def test_public_reading_pagination_archives_and_related_privacy(self):
        category = self.category('Essays', 'essays')
        tag = self.tag('Ideas', 'ideas')
        for number in range(11):
            self.article(f'article-{number:02}', category=category, tags=[tag],
                         references=[{'label': 'Public', 'url': 'https://example.com/public', 'is_public': True},
                                     {'label': 'Private secret', 'url': 'https://example.com/private', 'is_public': False}])
        self.article('hidden-draft', category=category, published=False, private_note='PRIVATE SECRET')
        first = self.client.get('/api/v1/public/articles')
        second = self.client.get('/api/v1/public/articles', {'page': 2})
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json()['count'], 11)
        self.assertEqual(len(first.json()['results']), 9)
        self.assertEqual(len(second.json()['results']), 2)
        self.assertFalse(set(x['slug'] for x in first.json()['results']) &
                         set(x['slug'] for x in second.json()['results']))
        self.assertEqual(self.client.get('/api/v1/public/articles', {'page': 3}).status_code, 404)
        self.assertEqual(self.client.get('/api/v1/public/articles/topic/essays').json()['count'], 11)
        self.assertEqual(self.client.get('/api/v1/public/articles/tag/ideas').json()['count'], 11)
        self.assertEqual(self.client.get('/api/v1/public/articles/topic/missing').status_code, 404)
        self.assertEqual(self.client.get('/api/v1/public/articles/hidden-draft').status_code, 404)
        detail = self.client.get('/api/v1/public/articles/article-00')
        self.assertEqual(detail.status_code, 200)
        self.assertIn('Illustrative body', detail.json()['safe_html'])
        self.assertEqual(len(detail.json()['related']), 3)
        self.assertNotIn('hidden-draft', json.dumps(detail.json()))
        self.assertNotIn('Private secret', json.dumps(detail.json()))
        self.assertEqual([ref['label'] for ref in detail.json()['references']], ['Public'])

    def test_two_saves_with_the_same_revision_give_a_conflict_not_a_server_error(self):
        """Autosave and Update sent at once: the second save must get 409, never a duplicate-revision 500."""
        from core.article_services import RevisionConflict, save_article
        topic = Category.objects.get(pk=self.category('Topic', 'topic')['id'])
        article = save_article(profile=self.profile, actor=self.owner,
                               values={'title': 'First', 'slug': 'first', 'category': topic})
        stale = Article.objects.get(pk=article.pk)  # the second request read the article before the first saved
        save_article(profile=self.profile, actor=self.owner, values={'title': 'Autosaved'}, item=article,
                     expected_revision=article.revision)
        with self.assertRaises(RevisionConflict):
            save_article(profile=self.profile, actor=self.owner, values={'title': 'Updated'}, item=stale,
                         expected_revision=stale.revision)
        self.assertEqual(Article.objects.get(pk=article.pk).title, 'Autosaved')
        self.assertEqual(ArticleRevision.objects.filter(article=article).count(), 2)
