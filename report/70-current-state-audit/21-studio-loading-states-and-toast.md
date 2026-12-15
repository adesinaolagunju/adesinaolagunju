# Studio: loading states and notifications

Local work on `main`. Not committed, not pushed, not deployed. No database, migration or hosted service was used.

## 1. Loading states

**Before.** Most actions (save, add, delete, move, publish, upload, restore) gave no feedback while the request ran. Some
buttons were disabled with no change in label, and some did nothing visible at all.

**Now.**

- **Whole Studio.** `frontend/lib/studio-client.ts` counts Studio requests in flight (`useStudioActivity`). While any is
  running, the shell (`frontend/components/admin/studio-shell.tsx`) shows a thin progress bar across the top of the
  page and a "Working…" status in the top bar. This covers loads and actions in every screen.
- **Each action button.** `frontend/components/admin/ui/busy-button.tsx` adds:
  - `BusyButton`: shows a spinner and the busy text ("Saving…", "Deleting…"), disables itself and sets `aria-busy`.
  - `useBusyAction()`: records which action is running (for example `delete-12`), and ignores a second start while one
    is running. Only the pressed button shows progress.
- **Screens updated:** Profile (basics, identity sections, move, delete, social links, create profile, portrait),
  influences, initiatives, experience (rows, skill groups, credential import), insights (articles bulk, topics and tags,
  restore, delete article), gallery (albums save and delete, photos save, bulk actions, create album, delete photo),
  media (upload, visibility, details, delete, and the picker's delete), dashboard (go live / take offline), inbox (mark
  read/unread, archive, restore, retry, delete), security (each action and revoke), privacy (save), contact and display
  (save), case study (delete), permanent delete dialog, and the shared Editor bar (save draft, publish/update,
  unpublish, schedule) and bulk bar (`ListView`).
- Sign out and "Sign out everywhere" show "Signing out…" and cannot be pressed twice.

## 2. Notifications

`frontend/components/admin/studio-shell.tsx` and `frontend/app/globals.css`:

- **Position:** top centre of the screen (was bottom right).
- **Auto-dismiss:** after 5 seconds (`TOAST_MS`). The timer restarts when a new notification replaces the old one, even
  if the message text is the same.
- The Dismiss button still works.

## 3. Verification

| Check | Result |
| --- | --- |
| `npx tsc --noEmit --incremental false` | exit 0 |
| `npx vitest run --testTimeout=15000 --hookTimeout=15000` | 31 files, 189 tests passed |
| `npx eslint components/admin lib/studio-client.ts components/public/about-page.tsx` | one error (a `setState` in an effect in `editor-shell.tsx`), removed; the file re-checks clean |

Not verified: no browser check on `localhost:3005` (the progress bar, spinners and toast position are visually
unchecked), and no Playwright e2e run. The default 5-second Vitest timeout was flaky on this host in an earlier run;
the passing run used the longer timeout.

## 4. Choices to check

- Notifications last 5 seconds. Error notifications use the same time; change `TOAST_MS` if you want errors to stay
  longer.
- The progress bar and "Working…" show for background reads too (for example the inbox count), so they can appear
  briefly on page load.
- Restart the frontend dev server to load the change.
