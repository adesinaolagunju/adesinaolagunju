# Keeping the account and site safe

This is security in plain language: what protects the admin area, what the owner should do, and where the limits are.

## The account

- There is exactly one kind of admin account: an active **superuser**.
- There is no public sign-up and no public password reset.
- The account must be created deliberately on the correct database by someone with server access.
- The backend checks the account and its permission on every admin request. The frontend hiding a button is not the security boundary.

## Signing in safely

- Use a strong, unique password stored in a password manager.
- Sign in at `/admin` only on the real site address.
- If two-factor authentication is enabled, keep the authenticator app secure.
- Sign out on shared computers.

Behind the scenes:

- the browser stores short-lived session cookies that JavaScript cannot read;
- every change requires a request from the exact site origin plus a CSRF token;
- the front office passes admin requests to the backend using a server-only secret;
- tokens are revoked when you sign out or revoke sessions.

## Two-factor authentication (optional)

Two-factor authentication adds a six-digit code from an authenticator app.

- It is optional and off by default.
- Enabling it shows ten one-time recovery codes. Save them offline immediately; they are shown only once.
- A recovery code can be used once if the authenticator is unavailable.
- Regenerating recovery codes invalidates all previous codes.
- Disabling two-factor requires the password and a valid second factor.
- There is no self-service reset if both the authenticator and every recovery code are lost.

## Sessions

The Security page lists active sessions.

- Revoke one session if a device is lost.
- “Revoke all” signs out every device.
- Existing access tokens remain valid for at most five minutes after revocation.
- Refreshing in multiple tabs at the same time can sign out a session; this is a known limitation.

## Secrets and configuration

Secret values are never shown in the app, reports, screenshots, or browser code.

- Django has a main secret, a token-signing key, and an internal service secret. They must be long, random, and different from each other.
- The frontend server shares the internal service secret with the backend. It must never be published to the browser.
- Database and email/image-provider credentials belong in a private secret store or ignored environment file.
- Rotating signing or encryption secrets can sign everyone out and make stored two-factor secrets unreadable; plan re-enrollment.

## HTTPS and headers

In production:

- use HTTPS everywhere;
- keep secure cookies enabled;
- use a trusted edge/proxy and make sure forwarded protocol headers cannot be spoofed;
- decide deliberately whether to enable HSTS preload (it is difficult to reverse);
- review the content security policy before adding third-party scripts, images, or embeds.

The default policy allows images from the configured image provider and privacy-enhanced YouTube embeds. Any new third-party origin needs an explicit review.

## What the app does not fully protect against

- The default rate limiting can be per-process; a shared cache and edge/WAF limits are still needed for production.
- `robots.txt` is a request, not access control.
- Public image URLs are accessible even if the content using them is later unpublished.
- Audit logs are deliberately limited and do not store request bodies or secrets.
- No system can guarantee that a third party honours crawler rules.

## Owner actions before going live

1. Supply independent secrets privately.
2. Set the exact allowed hosts, trusted origins, backend address, and public site address.
3. Confirm the proxy/HTTPS setup.
4. Configure shared rate limiting at the edge.
5. Enroll two-factor authentication and store recovery codes offline.
6. Review the content security policy when adding providers.
7. Take and test a backup before and after each production migration.

## If you are locked out

- If the password is lost: no public reset exists; recover through server-side owner intervention.
- If two-factor is lost: use a saved recovery code.
- If both are lost: direct owner intervention is required; there is no automated recovery route.
