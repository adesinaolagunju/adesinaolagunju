# 58 — Health check keeps an idle database active

**Status: COMPLETED (local); deployment pending**

Free-tier hosted databases pause after a week without user activity. Supabase's own guidance is that “a few user requests to the database each day” over the week prevent the pause, and it pauses free projects after **7 days** of low activity. A site with no visitors therefore needs something to query the database regularly.

## What changed

`GET /api/v1/health/live` now performs a **best-effort keepalive query** in addition to reporting process liveness:

- `backend/core/views.py` — new `touch_database()` helper runs `SELECT 1`, ignores the result, and logs a warning (exception class only) if the database is unreachable. `LiveView` calls it before returning.
- The response is still `200` with the same `{status, timestamp, request_id}` body; a database failure never changes it and never leaks details.
- `GET /api/v1/health/ready` is unchanged: it remains the strict check that returns `503` when the database is unavailable.
- `backend/tests/test_api.py` — liveness tests now mock the connection, assert the `SELECT 1` call, and assert that a database error still returns `200` without leaking the error text.
- `docs/api.md` — records that liveness performs the optional keepalive.

The query touches no table and no application data. It is the lightest possible round trip that registers as user activity on the database.

## Verification

| Check | Result |
| --- | --- |
| `manage.py test tests.test_api --settings=config.test_settings` | 8 tests passed |
| `GET /api/v1/health/live` (local) | `200`, ~0.17 s after the first connection (first call 1.87 s) |
| `GET /api/v1/health/ready` (local) | `200` |

The extra round trip is visible in the timing: liveness previously answered without a database connection.

## Important operational limit

The backend only touches the database when something calls it. On Render's free tier the service sleeps after about 15 minutes without **external** traffic; its own health checks do not keep it awake. So:

- Schedule an external request to `https://adesinaolagunju.onrender.com/api/v1/health/live` (or `/api/v1/health/ready`) **a few times a day**, for example with a free uptime/cron service. Each call wakes Render and runs the keepalive query.
- The first call after sleep pays Render's cold start; give the monitor a generous timeout (60–120 s).
- A single daily call may be borderline; 2–4 calls a day matches Supabase's “few user requests each day” wording.

The deployed backend still runs the previous build; this change only takes effect after the code is committed and Render redeploys. No commit, push or deployment was performed.

The frontend BFF `/api/health/live` forwards to this endpoint with a three-second timeout. A cold database connection can approach that budget; if the BFF probe is used for monitoring, prefer the backend URL directly or use the readiness route.

## Files changed

- `backend/core/views.py`
- `backend/tests/test_api.py`
- `docs/api.md`
- `report/58-health-database-keepalive.md` (this report)
