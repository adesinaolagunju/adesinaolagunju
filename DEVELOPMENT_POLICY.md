# Development policy

Consult this document before every implementation phase and write the next numbered completion report in `report/`.

- Implement achievable work rather than blocking a whole phase on old credential exposure, credential rotation, GitHub configuration, untracked files, existing environment settings, unavailable services, absent production infrastructure, or unrelated incomplete verification. Document warnings and outstanding recommendations.
- Preserve Git configuration, remote URLs and credentials. Do not rotate or revoke credentials, rewrite history, commit or push without authorization. Do not reproduce secrets in source, output or reports.
- Preserve supplied environment values. PostgreSQL using `DATABASE_URL` is the intended primary database. Preserve `backend/db.sqlite3`; do not delete, overwrite or automatically migrate its contents. Apply migrations only to an explicitly identified safe development target; otherwise defer them and use disposable isolated tests where available.
- Inspect relevant code and phase requirements, make reasonable reversible decisions, implement independent functionality, test what is available, fix failures and document limitations. Verify responsive UX where applicable. Do not claim checks passed when not run. Never deploy, send live email, or alter production data without explicit approval.
- Implement appropriate security, including superuser-only administration, secure authentication and backend permissions, input validation, CSRF protection, rich-text sanitization, secure uploads, and protection of unpublished and private administrative content when those features are built.
- Reports distinguish completed work, test evidence, verification pending, warnings and owner actions. Use `COMPLETED`, `COMPLETED WITH WARNINGS`, `IMPLEMENTED — VERIFICATION PENDING`, or `PARTIALLY IMPLEMENTED`; use `BLOCKED` only when no meaningful implementation work can proceed.
- These instructions supersede conflicting development-blocking conditions in the previously supplied OpenCode Implementation Handbook; original functional requirements, architecture objectives, UI/UX and testing requirements remain applicable.
