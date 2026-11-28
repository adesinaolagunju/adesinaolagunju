"""Isolated Next-to-Django smoke test; run after the frontend production build."""
import json
import os
import subprocess
import threading
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from wsgiref.simple_server import WSGIRequestHandler, make_server

os.environ.update({
    'DJANGO_SETTINGS_MODULE': 'config.settings',
    'PYTHON_DOTENV_DISABLED': '1',
    'SECRET_KEY': 'isolated-test-key',
    'ALLOWED_HOSTS': '127.0.0.1,localhost',
})
os.environ.pop('DATABASE_URL', None)

from django.core.wsgi import get_wsgi_application  # noqa: E402


class QuietWSGI(WSGIRequestHandler):
    def log_message(self, *args):
        pass


django_server = make_server('127.0.0.1', 0, get_wsgi_application(), handler_class=QuietWSGI)
threading.Thread(target=django_server.serve_forever, daemon=True).start()
mode = 'django'


class Upstream(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if mode == 'timeout':
            threading.Event().wait(4)
            return
        if mode == 'invalid':
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(b'{"unexpected":true}')
            return
        try:
            result = urllib.request.urlopen(
                f'http://127.0.0.1:{django_server.server_port}{self.path}', timeout=2,
            )
        except urllib.error.HTTPError as error:
            result = error
        self.send_response(result.status)
        for header in ('Content-Type', 'X-Request-ID'):
            if result.headers.get(header):
                self.send_header(header, result.headers[header])
        self.end_headers()
        self.wfile.write(result.read())


proxy = ThreadingHTTPServer(('127.0.0.1', 0), Upstream)
threading.Thread(target=proxy.serve_forever, daemon=True).start()
frontend = Path(__file__).resolve().parents[2] / 'frontend'
env = {**os.environ, 'BACKEND_URL': f'http://127.0.0.1:{proxy.server_port}'}
process = subprocess.Popen(
    ['npm', 'run', 'start', '--', '-p', '13029'], cwd=frontend, env=env,
    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, start_new_session=True,
)
try:
    for line in process.stdout:
        if 'Ready' in line:
            break
    else:
        raise RuntimeError('Next.js did not start')

    def get(path):
        try:
            response = urllib.request.urlopen(f'http://127.0.0.1:13029{path}', timeout=6)
        except urllib.error.HTTPError as error:
            response = error
        return response.status, json.load(response)

    status, body = get('/api/health/live')
    assert status == 200 and body['status'] == 'ok'
    status, body = get('/api/health/ready')
    assert status == 503 and body['error']['code'] == 'upstream_unavailable'
    status, body = get('/api/health/other')
    assert status == 404 and body['error']['code'] == 'not_found'
    mode = 'invalid'
    status, body = get('/api/health/live')
    assert status == 502 and body['error']['code'] == 'invalid_response'
    mode = 'timeout'
    status, body = get('/api/health/live')
    assert status == 504 and body['error']['code'] == 'upstream_timeout'
    print('Next-to-Django liveness, unavailable DB, allowlist, invalid payload and timeout: passed.')
finally:
    import signal
    os.killpg(process.pid, signal.SIGTERM)
    process.wait(timeout=10)
    proxy.shutdown()
    django_server.shutdown()
