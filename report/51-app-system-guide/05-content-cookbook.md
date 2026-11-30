# Content cookbook: creating and publishing, step by step

This is the practical “what do I click and in what order” guide. The exact labels can change as the Studio evolves, but the sequence and rules are stable.

## One-time setup: profile and site settings

Most public content depends on two things being public first:

1. **Site profile** — the person/brand the site represents.
2. **Site settings** — navigation, social links, résumé visibility, and other site-wide choices.

To make them public:

1. Open **Profiles** and create or edit the profile.
2. Fill in the name, headline, and biography with approved facts.
3. Set **status = published**, **approved = true**, and a **publish time** now or in the past.
4. Do the same for the profile’s **site settings**.
5. Confirm the profile slug matches the frontend’s configured profile slug.

Until both are public, pages such as the homepage and identity pages can show “not available”.

## The universal publishing sequence

For almost every content type:

1. **Create a draft.** Leave status as draft and approval off.
2. **Fill in facts.** Only approved, verifiable information. Do not invent dates, metrics, employers, testimonials, or endorsements.
3. **Attach media.** Use ready, public images where the content is public.
4. **Set domain-specific flags.** Consent for gallery, verified claims for portfolio metrics, rights for video/attachments, confidentiality where needed.
5. **Preview.** Check layout, wording, dates, and links.
6. **Approve.** Turn on approval when review is complete.
7. **Publish.** Set status to published and choose now or a future schedule.
8. **Verify the public page.** Check navigation, sitemap eligibility, and mobile layout.

A future publish time keeps the item private until it is due. No background worker is needed for that.

## Profile, settings, and social links

- Profile: name, headline, biography, portrait, publication state.
- Settings: navigation visibility, social links toggle, résumé toggle, and site-wide options.
- Social links: shown publicly only when the profile and settings are public and social links are enabled.

The public shell uses these to decide which menu items appear. If settings are unavailable, the site shows a neutral shell.

## Identity sections

Open a profile and choose **Manage identity**.

- Supported kinds: biography chapter, acknowledgement, value, mission, vision, philosophy, milestone.
- New sections start **private and draft**.
- To publish: mark shareable, approve, publish, and set a due time; the parent profile and settings must also be public.
- Milestones can be undated or year/month/day precise. Public display never invents missing date parts.
- Use the move controls to reorder chapters. Archiving is reversible.

## Career

Open a profile and choose **Manage career**.

Tabs cover organizations, education, experience, skill groups, skills, certifications, and credential import.

- Experience can be current/ongoing and confidential. Confidential roles appear only as a dated “Confidential experience — details withheld”.
- Skills are names and groups only; no percentages or invented levels.
- Certifications: a verification link is public only when the record is marked verified. Certificate images must be public and ready.
- Credential import accepts a JSON list, creates **private drafts only**, and never publishes automatically. Always run a dry run first.
- The résumé page appears only if the owner enables it and public career content exists.

## Portfolio

Open a profile and choose **Manage portfolio**.

A case study can include:

- title, slug, category, summary, role, and precision-aware dates;
- problem, solution, architecture, outcomes, lessons, and custom sections;
- evidence-backed metrics (published only when the claim is approved);
- public links (HTTP/HTTPS only);
- cover, gallery, and architecture images;
- technology stack labels.

Rules:

- Confidential projects are not public.
- A project with no public image shows a “Screenshot withheld” placeholder.
- Sections, metrics, links, and media can be reordered before saving.
- Preview includes pending sections but excludes private notes, unapproved claims, private links, and confidential screenshots.
- Archiving is a soft delete; permanent deletion is not provided.

## Writing and articles

Open **Writing** to list articles, or create a new one.

The editor provides:

- a rich-text body with headings, lists, quotes, code, tables, links, images, attachments, and privacy-enhanced YouTube placeholders;
- a metadata sidebar for status, approval, scheduling, taxonomy, cover, author, SEO, canonical URL, `noindex`, and private editorial notes;
- autosave and a conflict warning;
- saved and unsaved previews;
- revision history with restore.

Rules:

- The server rejects raw HTML; only the approved document format is stored.
- Images and attachments must be registered, ready, and public.
- Draft save forces draft/unapproved/no schedule.
- Publish sets published/approved and uses now or your scheduled time.
- Autosave never changes publication state.
- Restore brings back editorial fields but keeps the current publication state.
- External canonical articles are excluded from the site’s sitemap.

## Gallery

Open **Gallery** to create entries and manage taxonomy.

Rules:

- An entry needs explicit **consent** before publication.
- The image must be ready and public.
- Alt text, caption, credit, date, and location are editorial fields.
- Public URLs work independently of gallery state, so never use public media for confidential images.
- Current Studio limitation: no multi-file upload and not every taxonomy/date control is exposed. Use single-image selection/upload and basic metadata editing.

## Professional content

Open **Professional** for initiatives, programmes, teaching resources, speaking events, and media appearances.

- Only approved, due, published records are public.
- Metrics appear only when verified.
- Video embeds and attachments require approved rights; the visitor must choose to load a video.
- Current media library handles images only, so file attachments are limited to images.
- Some programme/teaching relationships are supported by the backend but not yet editable in the Studio form.

## Influences and services

Open **Editorial**.

- Influence: name, contribution, category, optional public reference, optional book title/URL. Naming someone is not an endorsement.
- Service: name, description, category, availability, optional enquiry URL. The enquiry button appears only for available published services with an approved link.
- Private notes stay private.

## Homepage curation

The homepage is not a separate page editor. It is assembled from published content:

- featured projects, articles, and gallery entries (use the featured flags and order);
- initiatives and programmes (use display positions);
- milestones and philosophy sections;
- the profile’s registered public portrait;
- an enquiry link from an available service.

To change the homepage, change the underlying content and its featured/order settings.

## Scheduling, conflicts, and archiving

- **Scheduling**: set a future publish time. The item stays private until due.
- **Conflict (409)**: someone saved a newer revision first. Review and choose deliberately; do not blindly overwrite.
- **Archive**: hides content but keeps it. Most content cannot be permanently deleted.
- **Slug change**: a previously public profile slug may redirect while the profile remains public; article slug conflicts are rejected.

## Pre-publish checklist

- [ ] Facts, names, dates, and numbers are approved and accurate.
- [ ] No private notes, confidential details, or synthetic placeholder text remain.
- [ ] Media is public only if it is safe to be public; consent/rights are recorded.
- [ ] Taxonomy, cover, canonical URL, and `noindex` are intentional.
- [ ] Status = published, approval = true, publish time is due (or scheduled deliberately).
- [ ] Parent profile and settings are public.
- [ ] Preview looks correct on desktop and mobile.
- [ ] The public page and navigation behave as expected.
