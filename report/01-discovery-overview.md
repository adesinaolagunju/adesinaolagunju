# Workspace discovery

## Scope

Read-only inspection of workspace source and configuration; generated folders, dependencies, Git internals, database contents, and environment file contents were not inspected. No commands that run, build, test, install, or migrate the projects were executed. Secret values are omitted.

## Tree

```text
.
├── .gitignore
├── backend/
│   ├── config/          # Django settings, URL and server entry points
│   ├── manage.py
│   ├── requirements.txt
│   ├── db.sqlite3       # existing local database, contents not inspected
│   ├── .env             # private local configuration, contents not inspected
│   └── .env.example
├── frontend/
│   ├── app/             # Next.js App Router root page and layout
│   ├── public/          # starter SVG assets
│   ├── package.json, package-lock.json
│   ├── next.config.ts, tsconfig.json, eslint.config.mjs
│   ├── README.md, AGENTS.md, .gitignore
└── report/
```

Virtual environment, node_modules, Next build artifacts and Python caches exist but were excluded. No root workspace manifest, CI configuration, or container configuration was found. Git reports both project directories and the root ignore file as untracked; `git ls-files` returned no tracked files. This is an observation, not a request to initialize or commit anything.

## Projects

| Project | Stack | Dependency manager | Important versions |
| --- | --- | --- | --- |
| `backend/` | Python, Django | pip / requirements.txt | Django 6.1.3; python-dotenv >=1.0,<2 |
| `frontend/` | TypeScript, React, Next.js, Tailwind CSS | npm lockfile | Next 16.4.6; React/React DOM 19.3.0; Tailwind 4.3.3; TypeScript ^5; ESLint ^9 |

The frontend README lists several package managers, but the checked-in manifest evidence is npm's lockfile. See the project reports for commands and configuration.
