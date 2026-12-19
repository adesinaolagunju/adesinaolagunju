# 83 — Local environment restoration

**Status: COMPLETED WITH WARNINGS**

## Completed

- Created private, ignored `backend/.env` and `frontend/.env.local` for local Django and Next.js.
- Preserved the supplied development database URL; configured local ports 8001 and 3005, generated independent local application secrets and matching shared secrets, and used the documented profile slug.
- Preserved the supplied Cloudinary cloud name for public media, but did not enable production media-write or email credentials.
- Ignored the two downloaded root environment files to reduce accidental inclusion in Git.

## Verification

- Django `manage.py check`: passed.
- Confirmed the database URL matches the supplied backend file, shared secrets match, provider write credentials are unset, private files have owner-only permissions, and all four environment files are ignored.
- No database connection, migration, live provider operation, frontend server, or end-to-end test was run.

## Warnings and owner actions

- The downloaded frontend file contains variable names only, not values; the documented profile slug and local defaults were used.
- Media uploads and outbound email require separate development provider credentials. The supplied files remain unchanged and may contain production credentials.
- Confirm the development database is ready and review migrations before applying them. Existing process environment variables can override these files.
