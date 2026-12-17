# 13 — Fix first: bugs and performance problems found during this study

These should be fixed **before** any redesign work, because they affect what visitors see today. None were fixed as part of this report (the task was analysis and proposals only).

## 1. Experience page never loads (critical)

- **Symptom:** `/experience` always shows "This page is temporarily unavailable." (`assets/before/experience-desktop.png`).
- **Measured:** `PublicCareerView` (`backend/core/career_views.py`, route `public/career/<slug>`) runs **140 SQL queries** for the current data and takes **31–34 s** against the configured database (about 220 ms round-trip per query). Breakdown: 50 × `core_careerorganization`, 42 × `core_skill`, 25 × `core_mediausage`, 17 × `core_siteprofile`, plus single queries for the rest.
- **Why it fails:** the frontend's public upstream timeout is 10 s by default (`frontend/lib/upstream-timeout.ts`, `PUBLIC_UPSTREAM_TIMEOUT_MS`; the e2e fixture uses 3 s), so the fetch is abandoned and the error state is rendered.
- **Fix:** in the career view and serializers:
  - `Experience.objects.select_related('organization')`
  - `.prefetch_related('skills__group')` for experiences and credentials
  - `Credential.objects.select_related('organization').prefetch_related('skills')`
  - load all certificate `MediaUsage` rows for the profile's credentials in **one** query (`object_id__in=[…]`) and map them in Python
  - fetch the profile and settings once and pass them down instead of re-reading them per item
  - add `assertNumQueries(≤ 25)` in `backend/tests` so this cannot regress.
- **Also check** the site-identity endpoint (11 queries, 2.2 s) and the portfolio and identity endpoints with the same technique.
- **Hosting note:** about 220 ms per query suggests the app server and the database are far apart (different regions). Putting the backend and PostgreSQL in the same region (for example both on Render in the same region) cuts every page's time a lot.

## 2. Gallery lightbox always visible (high)

- **Symptom:** under the gallery grid, a full-width navy panel with Previous / Next / Close and the first image is always shown (`assets/before/gallery-desktop.png`), even though the `<dialog>` is not open (`open=false` confirmed in the browser).
- **Cause:** `app/globals.css:606` sets `.gallery-dialog { … display: grid; … }`. That overrides the browser's built-in `dialog:not([open]) { display: none; }`.
- **Fix:** change the selector to `.gallery-dialog[open] { display: grid; … }`, or add `.gallery-dialog:not([open]) { display: none; }`. Add an e2e assertion that the dialog is not visible on load.

## 3. Case studies have an empty main column (high: data and UX)

- All 16 `ProjectSection` rows are `draft` and the legacy `problem`/`solution`/… fields are empty, so `/work/<slug>` shows a big blank area (`assets/before/work-aice-desktop.png`).
- **Owner quick fix:** publish the sections in the Studio.
- **Product fix:** sections inherit the case study's publication state (file 08 §5, file 12), and the Dashboard warns about published parents with draft children.

## 4. Article author shows the username (medium)

- "By adesina-olagunju" in the article header and author box (`assets/before/article-desktop.png`). The page should show the profile display name ("Adesina Olagunju"). Check `components/public/article-pages.tsx` and the article serializer (`author` field).

## 5. Blurry images (medium)

- The insights featured cover is a 554 × 554 asset rendered at about 750 px wide (`assets/before/insights-desktop.png`).
- **Fix:** the Studio warns when an image is narrower than its largest display size (covers ≥ 1200 px wide). The public card never upscales: it uses `max-width: <intrinsic width>`, or the smaller "side image" card layout when the image is small.

## 6. Empty sections shown publicly (low)

- "Speaking — Nothing published here yet" and "Media appearances — Nothing published here yet" on `/initiatives`. Hide empty groups.

## 7. "Dates withheld" text (low)

- On `/work` cards and in the case study ("Dates withheld"). Show nothing when there is no date.

## 8. Hard-coded light mode and theme colour (low, solved by file 03)

- `app/layout.tsx:43-46` fixes `themeColor: "#14213D"` and `colorScheme: "light"`.

## 9. Verification that was and was not done

| Check | Done? |
|---|---|
| Read every table in the database (read-only transaction) | Yes |
| Screenshots of 11 public pages + admin sign-in at 1440 and 390 px | Yes (`assets/before/`) |
| Query count and timing of the career and site-identity endpoints | Yes |
| Confirmed the gallery dialog is closed while visible | Yes (DOM check) |
| Studio screens on the real data | **No.** No sign-in was used. Studio findings are from the code and the earlier fixture screenshots. |
| Lighthouse / axe on the current site | No (not needed for a proposal; run before and after the redesign) |
| Any code, migration or data change | **No.** Nothing was changed. |
