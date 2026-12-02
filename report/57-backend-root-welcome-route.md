# 57 — Backend root welcome route

**Status: COMPLETED**

The Django backend previously returned `404` for `/` because only `/api/v1/` was routed. `http://127.0.0.1:8000/` now returns `200 OK` with the plain text:

```
Welcome to Adesina Olagunju Personal Brand
```

## Change

- `backend/config/urls.py` — added `path('', root, name='root')` before the API include.
- `backend/core/views.py` — added a small `root` view returning `HttpResponse` with `Content-Type: text/plain; charset=utf-8`.
- `backend/tests/test_api.py` — added `test_root_returns_welcome_text`, asserting status `200`, the exact text, and a `text/plain` content type.

The route is unauthenticated and read-only. It exposes no data beyond the fixed welcome line, and the `X-Request-ID` and security headers still apply through the existing middleware.

## Verification

| Check | Result |
| --- | --- |
| `manage.py test tests.test_api --settings=config.test_settings` | 7 tests passed |
| `manage.py check --settings=config.test_settings` | no issues |
| `GET http://127.0.0.1:8000/` | `200 OK`, body `Welcome to Adesina Olagunju Personal Brand` (42 bytes) |
| `GET http://127.0.0.1:8000/api/v1/health/ready` | `200 OK` |

## Notes

- The route is defined for every environment, so a deployed backend would serve the same text at `/` once this is committed and redeployed. That deployment was not performed.
- No frontend, production data, credentials or deployments were touched.
- The earlier duplicate local start attempt failed with “port already in use” because the existing dev server was still running; the running server reloaded the changed files and served the new route.
