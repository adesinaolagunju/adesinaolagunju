# Publishing workflow

**Status: operational guidance for Studio/admin workflows.** This document describes how content moves from draft to public visibility in the current implementation. It does not authorize publishing owner content; all real content, dates, media rights and confidential flags require owner review and explicit approval.

## Roles and access

- Only an active Django superuser can use Studio/admin endpoints. Backend authorization is authoritative; frontend hiding is not access control.
- All Studio mutations go through same-origin BFF allowlists with exact Origin checks, CSRF for mutations, bounded payloads and `private, no-store` responses.
- No public signup or password reset exists. TOTP enrollment/recovery codes are owner-managed.

## Standard publication flow

1. **Create draft:** create content in Studio with `status=draft`, `approved=false`, and no premature `publish_at` unless scheduling is intended.
2. **Attach approved media:** upload/select media through the media library. Confirm alt/caption/credit/focal point as applicable. Do not attach confidential material as public Cloudinary assets.
3. **Review content:** verify factual accuracy, dates, spelling, confidential flags, consent, canonical URL, `noindex`, taxonomy, links and references. Remove synthetic/fixture text.
4. **Approve:** set `approved=true` only when owner review is complete. Approval alone does not publish unless status and publish time also satisfy the gate.
5. **Publish or schedule:** set `status=published` **and** `publish_at` to now/past for immediate publish, or a future UTC time for scheduled publication. Scheduled items remain non-public until due.

   > **Empty publish time means hidden.** `status=published` + `approved=true` with `publish_at=null` never satisfies the public gate (`publish_at__lte=now` never matches `NULL`). The Studio now blocks this combination and offers a **Publish now** shortcut. A gallery entry can look published while the whole site stays `404` if the parent profile has no publish time.
6. **Verify:** check the public route, sitemap/feed eligibility, metadata/canonical, mobile layout and admin/private headers. Use isolated local checks where possible; live checks require owner authorization.
7. **Archive/unpublish:** set `status=archived` or remove approval/publish state through Studio. Public routes must return 404/no-store behavior as implemented.

## Domain-specific checks

| Domain | Required checks |
| --- | --- |
| Profile/settings/social | Public profile and site settings must be published, approved AND have a due `publish_at` for dependent public content. All public routes `404` while the profile is not visible. Review `SITE_PROFILE_SLUG` alignment and social links. |
| Identity/career | Confirm dates, organization names, credential verification, confidentiality, private source notes and resume visibility. |
| Portfolio | Confirm project classification, confidentiality, approved metrics/links/media, and evidence-backed claims. |
| Writing | Use rich-text editor; server sanitizes allowlisted Tiptap. Review excerpt, category/tag, references, SEO fields, canonical override and `noindex`. Restore revisions carefully; revisions are private. |
| Gallery | Require consent before public gallery publication. Confirm rights/credit/caption/date/location and public-ready image asset. |
| Professional | Verify rights for media appearances/attachments/video embeds and evidence for metrics. Do not imply endorsements. |
| Contact/newsletter | Keep contact inbox private. Newsletter/campaign/test send remain disabled until activation checklist is complete; never use production subscribers as fixtures. |

## Preview, cache and indexing behavior

- Studio previews are private and `no-store`. Unsaved preview validates/sanitizes submitted rich text without persistence.
- Public HTML/media responses are currently `no-store`; shared/tagged caching is disabled until Phase 24B durable invalidation is accepted.
- `robots.txt`, sitemap, feeds and llms files include only eligible public content and exclude private/admin/newsletter-token surfaces. Preview deployments emit `noindex` and `Disallow: /`.
- Article `noindex` and external canonical overrides are owner decisions; external canonical articles are excluded from the site's own sitemap.

## Known workflow limitations

- Phase 15/16 functional gaps remain: gallery multi-file upload/Studio taxonomy controls and professional document attachments/relationship selectors are incomplete.
- Phase 25 import/editorial approval is blocked; no owner import should be treated as approved content.
- No background publication worker exists; scheduled visibility is request-time. Durable invalidation/shared cache remains incomplete.
- There is no public editorial workflow beyond the single superuser Studio model. No public comments or multi-user approval queue are implemented.