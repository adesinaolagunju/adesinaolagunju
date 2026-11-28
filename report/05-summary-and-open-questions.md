# Read first: summary and open questions

## What you have built

This workspace has a Django backend scaffold and a Next.js frontend scaffold. The frontend currently shows the default starter page; the backend has Django's admin route and configuration names for a database, media service and email provider, but no custom API or connected integrations. An existing SQLite file is present; its contents were not examined. The product's intended behavior is not yet evident from the code.

## Working conventions

- Follow existing Django structure and Python naming/style; keep configuration secrets outside source control.
- Follow the Next.js App Router, strict TypeScript, existing component naming, Tailwind styling and ESLint configuration. Before changing frontend code, follow `frontend/AGENTS.md` and consult the relevant installed Next.js documentation.
- Do not assume application-specific patterns exist where the scaffolds have none. Agree on new architecture and tests as functionality is introduced.
- After each task, write the next numbered Markdown report under `report/`.

## Risks and unknowns

- Django has no active `DATABASES` configuration; the presence of a database URL does not connect it.
- `DEBUG` is enabled and hosts are not configured for production. Secret settings fall back to empty strings.
- PostgreSQL, Cloudinary, and Resend have no implemented integration in the inspected code; no frontend/backend communication exists.
- No application tests or CI/CD are present in the inspected files. Starter metadata and content remain.
- Credentials previously appeared in source during the earlier task; rotate them if they were shared. Git reports current project files as untracked.

## Questions for the owner

1. What product should this workspace become, and what are the first user flows?
2. Should PostgreSQL be the primary database, and is the existing SQLite file disposable or important?
3. What are the intended Cloudinary and Resend workflows, and should the backend own all service credentials?
4. How should the frontend and Django communicate, authenticate users, and be deployed?
5. Are the current untracked Git state and starter scaffolds intentional, and are there other repositories or documentation to study?

## Suggested next steps

Clarify the product and architecture; confirm data and deployment choices; plan secure environment handling and credential rotation if needed; then establish database connectivity, an API contract, and tests before implementing the first flow. No code changes are proposed without your direction.
