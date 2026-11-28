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

import django  # noqa: E402
from django.conf import settings  # noqa: E402

temp = tempfile.TemporaryDirectory(prefix='auth-test-', dir='/tmp/opencode')
settings.DATABASES['default']['NAME'] = str(Path(temp.name) / 'isolated.sqlite3')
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
preview = create_profile(actor=owner, slug='isolated-preview', display_name='Isolated preview marker')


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
       'INTERNAL_AUTH_SECRET': settings.INTERNAL_AUTH_SECRET, 'NEXT_PUBLIC_SITE_URL': origin}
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
    stored.pop('admin_access')
    status, _, data = request('/api/admin/logout', 'POST', {}, {'Origin': origin, 'X-CSRF-Token': csrf})
    assert status == 200 and data == {'ok': True}
    assert request('/api/admin/me')[0] == 401
    print('BFF origin, CSRF, login, private preview, mocked media upload/list/delete and logout: passed.')
finally:
    os.killpg(process.pid, signal.SIGTERM)
    process.wait(timeout=10)
    django_server.shutdown()
    temp.cleanup()
