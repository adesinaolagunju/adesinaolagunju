# Cross-project architecture

```text
Browser
  └── Next.js frontend (starter home page)
        └── no backend requests found

Django backend
  ├── /admin/ → Django admin (database configuration currently absent)
  └── environment settings → PostgreSQL / Cloudinary / Resend credentials
                            (no integrations found)
```

The frontend and backend coexist in the same repository but no shared code, API contract, HTTP client, proxy, CORS setup, or authentication integration was found. The environment settings suggest possible intended infrastructure, but they do not establish an operational connection.

No Docker/Compose files or CI/CD configuration were found in the inspected workspace. The Next.js starter README refers to Vercel as a deployment option, not evidence of a deployed service. No backend deployment configuration was found.

Potential integration decisions—including API shape, frontend/backend origins, database configuration, media uploads, email delivery and deployment—remain open.
