# Data classification

**Status: documentation only.** This matrix summarizes how the current codebase classifies and handles data. It is not a legal privacy notice and does not authorize publication, export, provider transfer or production-data changes. Do not reproduce secrets, raw tokens, private addresses or unpublished content in reports.

## Classification levels

| Level | Meaning | Default handling |
| --- | --- | --- |
| Public | Approved content intentionally visible on public routes/feeds | Publication gate required; public APIs use `no-store`; only approved published due records with public parents/media/consent gates are exposed. |
| Private | Authenticated administrative or owner-only data | Superuser-only backend authorization, same-origin BFF allowlist, Origin/CSRF for mutations, host-only HttpOnly cookies, `private, no-store`, `noindex, nofollow`. |
| Confidential | Sensitive content that must not be publicly disclosed | Keep draft/private/confidential flags set; do not use public media URLs; public APIs must omit or 404. |
| Restricted/secret | Credentials, tokens, signing keys, provider secrets | Never in source, reports, screenshots, logs or `NEXT_PUBLIC_` vars; owner-managed secret store only. |
| Operational aggregate | Non-PII aggregate telemetry or sanitized audit metadata | Strict allowlists, bounded retention, no request bodies/raw tokens/addresses/IPs in stored aggregates. |

## Model/state matrix

| Domain | Primary models/tables | States/gates | Classification | Notes |
| --- | --- | --- | --- | --- |
| Identity/profile | `SiteProfile`, `ProfileSlug`, `SiteSettings`, `SocialLink` | `status`, `approved`, `publish_at`; settings/social visibility; per-field public switches for contact email, WhatsApp, location; profile slug reservation/redirect | Public when fully published; otherwise private | Public serializers omit owner/revision/audit/private fields. Contact email, WhatsApp, and location are exposed publicly only when their individual show-public switches are enabled and profile/settings are public. Social links require public settings and `show_social_links`, and are managed/archived in Studio (no delete). |
| Identity narrative | `IdentitySection` | publication gate + `is_private`; `date_precision`; milestones/chapters/values | Public, private, or draft | Private sections and source notes never appear in public APIs. |
| Career | `CareerOrganization`, `Education`, `Experience`, `Credential`, `SkillGroup`, `Skill` | publication gate; experience `is_confidential`; credential verification | Public, confidential, or private | Confidential experience may publish a generic placeholder only where implemented; credentials must not expose private IDs. |
| Portfolio | `Project`, `ProjectSection`, `ProjectMetric`, `ProjectLink`, `ProjectMedia`, `Technology` | publication gate; project `is_confidential`; metric/link/media approval flags; `classification` | Public, confidential, or private | Confidential projects return 404 publicly. Evidence-based metrics only; no invented ratings/prices. |
| Writing | `Article`, `ArticleRevision`, `Category`, `Tag`, `Reference` | publication gate; article `noindex`; canonical override; reference `is_public`; revisions private | Public, private, draft, scheduled | Raw client HTML is not stored; server sanitizes/renders allowlisted Tiptap. Revisions/private notes never public. |
| Gallery | `GalleryEntry`, `GalleryCategory`, `GalleryTag`, `Album`, `MediaUsage` | publication gate; `has_consent`; public ready image; taxonomy visibility | Public only with consent and public-ready media; otherwise private | Public media URLs are independently accessible; do not use public assets for confidential material. |
| Professional | `Initiative`, `Programme`, `TeachingResource`, `SpeakingEvent`, `MediaAppearance`, `Influence`, `Service` | publication gate; verification/rights/approval flags; evidence fields | Public or private | No endorsement, testimonial or synthetic metric may be presented as real. |
| Contact | `ContactMessage` | inbox status, notification state, submission key | Private/PII | No public GET. Contains name/email/subject/message/consent metadata; provider acceptance is not delivery proof. |
| Newsletter | `NewsletterSubscriber`, tokens, suppressions, outbox, deliveries, campaigns, cooldowns/rate buckets, consent/audit records | status/suppression/token hash/lease/provider outcome | Private/PII | Raw tokens/addresses are not stored in outbox; suppression preserved across deletion/anonymize rules; one-click unsubscribe POST only. |
| Analytics/audit | `AnalyticsDaily`, `AdminAuditEvent`, `PrivacySettings` | date bucket, allowlisted path/event, sanitized metadata | Operational aggregate/private admin | No IP/user-agent/cookie/visitor ID stored in aggregates. Audit rows contain actor/action/object/bounded metadata only. |
| Auth/session/2FA | `AdminSession`, `AdminTwoFactor`, `AdminRecoveryCode` | revocation, expiry, verified/enabled, used-at | Restricted/private | TOTP secrets encrypted at rest; recovery codes hashed/one-time. No public signup/password reset. |
| Media/files | `MediaAsset`, Cloudinary objects, generated PDFs | `visibility`, `upload_status`, `checksum`, managed prefix | Private by default; public only when explicitly intended | Reconciliation/cleanup are owner-gated. PDF/document attachment support is limited by current implementation. |

## Publication and visibility rules

- **Publication gate:** `status='published' AND approved=True AND publish_at <= now`, plus required parent visibility and domain-specific gates.
- **Preview/admin:** private `no-store`, `noindex`, superuser-only. Preview responses must not be cacheable.
- **Public APIs:** `no-store`; explicit serializers omit owner/revision/private-note/internal fields.
- **Media:** `MediaAsset.visibility` defaults private; public delivery does not imply CMS publish/consent/rights. `MediaUsage` links assets to records.
- **Retention:** analytics/newsletter retention commands are dry-run by default and destructive only with explicit apply. Contact/newsletter/provider retention outside implemented commands is owner policy.

## Prohibited handling

- No secrets in client bundles, reports, screenshots or `NEXT_PUBLIC_` variables.
- No production data export/import into disposable tests.
- No public indexing/caching of admin, preview, newsletter token or private routes.
- No claim that aggregate analytics identifies individuals.