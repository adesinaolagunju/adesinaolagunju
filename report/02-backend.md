# Backend: Django

## Purpose and architecture

The code is a Django project scaffold. Its eventual product purpose is not defined by the backend code. `manage.py` runs Django management commands; `config/settings.py` defines configuration; `config/urls.py` routes only `admin/`; `config/asgi.py` and `config/wsgi.py` expose application entry points. The installed apps and middleware are Django defaults. There are no custom apps, views, APIs, models, migrations, or application tests in the inspected tree.

Request flow is Django server entry point → middleware → root URL configuration → Django admin, when the route matches. Database-backed admin operations cannot be assumed functional: no `DATABASES` setting is active. A commented-out SQLite configuration and an existing `db.sqlite3` file do not establish what data or schema that file contains.

## Configuration and data

`config/settings.py` loads `backend/.env` using python-dotenv. It reads these names (values not inspected): `SECRET_KEY`, `DATABASE_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `RESEND_API_KEY`, `DEFAULT_FROM_EMAIL`, `CONTACT_RECEIVER_EMAIL`. Existing process environment variables take precedence under python-dotenv's default behavior.

`DATABASE_URL` is stored as a setting but is not translated into Django's `DATABASES`; no PostgreSQL driver is listed. Cloudinary and Resend values likewise have no corresponding SDKs or application integration in the inspected files. Django's built-in authentication, sessions, and admin imply database needs but do not define application-specific data.

## Conventions and quality

- Standard generated Django layout, snake_case Python names, single-quoted strings in settings.
- No application-specific logging or error-handling strategy and no tests found; Django's built-in mechanisms are present.
- `DEBUG` is hard-coded true, `ALLOWED_HOSTS` is empty, and the secret key defaults to an empty string; these settings are not production-ready. The local secret file is ignored by Git. Credentials were previously present in source during the earlier task; if shared, rotate them.
- No TODO/FIXME/HACK/XXX markers found in inspected non-generated source. Commented SQLite configuration is inactive. Dependency freshness was not checked against a registry.

## Commands (not executed during this study)

From `backend/`, install using `python -m pip install -r requirements.txt`, run the development server using `python manage.py runserver`, and run Django's test runner using `python manage.py test`. There is no separate build or lint command configured. Database-dependent commands, including migrations and database-backed tests, require a working `DATABASES` configuration first. A suitable `SECRET_KEY` and other desired environment values must be provided privately.
