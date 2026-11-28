# Frontend: Next.js

## Purpose and architecture

The frontend is a create-next-app starter, not yet a product-specific interface. The App Router renders `app/page.tsx` as the home page inside `app/layout.tsx`. The layout supplies metadata, Geist font variables, and global CSS; the page uses `next/image`, Tailwind utility classes, and public Next.js/Vercel assets and links. No frontend-to-backend calls, user-facing application flows, client state, or forms appear in the inspected code.

## Key files and configuration

- `app/page.tsx`: starter landing page.
- `app/layout.tsx`: root HTML, font setup and starter metadata.
- `app/globals.css`: Tailwind import, theme variables, dark-mode colors, and body defaults.
- `next.config.ts`: enables `agentFeedback`, `cacheComponents`, `partialPrefetching`, and a Turbopack Tailwind CSS loader rule.
- `tsconfig.json`: strict TypeScript, bundler resolution, no emit, and `@/*` alias.
- `eslint.config.mjs`: Next core-web-vitals and TypeScript presets.
- `public/`: starter SVGs; `app/favicon.ico`: favicon.
- `AGENTS.md`: instructs future frontend work to consult the installed Next.js documentation for relevant APIs before coding.

`package.json` specifies Next 16.4.6, React 19.3.0, React DOM 19.3.0, Tailwind 4.3.3, TypeScript ^5, and ESLint ^9; `package-lock.json` identifies npm as the evidenced package manager. The README is starter documentation and mentions Vercel, but does not establish an actual deployment.

## Data, conventions, and quality

There are no models, schemas, migrations, environment variable reads, external API clients, application state management, custom logging or error-handling patterns in the inspected frontend source. The page uses double-quoted imports/strings, PascalCase React components, TSX, and utility-first styling. No tests or test script were found. The metadata and displayed content remain starter defaults. No TODO/FIXME/HACK/XXX markers were found in non-generated source. Dependency freshness and experimental-option compatibility were not independently verified.

## Commands (not executed during this study)

From `frontend/`: `npm install` or `npm ci` to install, `npm run dev` to develop, `npm run build` to build, `npm run start` to serve a production build, and `npm run lint` to lint. No test script is defined. The README identifies `http://localhost:3000` as the development URL.
