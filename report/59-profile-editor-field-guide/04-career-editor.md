# 04 — Career, education, skills and certifications

## What this screen is for

`/admin/profiles/[id]/career` is one client component (`CareerEditor`) with six data tabs plus an import tab:

| Tab | Resource key | Backend collection | What it holds |
| --- | --- | --- | --- |
| Organizations | `organizations` | `/api/v1/admin/career/organizations` | Employers, schools and credential issuers that other entries can link to. |
| Education | `education` | `/api/v1/admin/career/education` | Degrees and qualifications. |
| Experience | `experiences` | `/api/v1/admin/career/experiences` | Roles, achievements and confidential redaction. |
| Skill groups | `skill-groups` | `/api/v1/admin/career/skill-groups` | Named groups of skills. |
| Skills | `skills` | `/api/v1/admin/career/skills` | Individual skills inside a group. |
| Certifications | `credentials` | `/api/v1/admin/career/credentials` | Credentials, verification and certificate images. |
| Import | — | `/api/v1/admin/career/credentials/import` | Bulk-create private draft credentials from JSON. |

Every hierarchy is scoped to one profile. A common mistake is creating a skill in the wrong profile's editor; the backend rejects cross-profile links with a `400`.

## Layout and shared controls

- Left card: the entry list. Each row shows a title (role, degree, title or name), a status chip, `Revision N`, `· confidential` when applicable, `· overlaps <ids>` for experiences, and an **Archive** link.
- Right card: **New private entry** or **Edit entry**.
- **New entry** always resets to a draft with `approved=false`, no publish time and no media.
- Selecting another tab or another row asks “Discard unsaved changes?” when the form is dirty.
- The Save button is disabled until something changes.
- Every save sends status, approval, publish time and `expected_revision` (for edits). The success message reminds you that public visibility still needs a published profile and site settings.
- Archive is a soft delete: `DELETE` with `expected_revision` sets `status=archived`. There is no permanent delete in Studio.
- A `409` means the revision is stale or the slug is taken. The editor tells you to reload before retrying.

### Common publication fields on every resource

| Label | Field | Default | Rule |
| --- | --- | --- | --- |
| Status | `status` | `draft` | `draft`, `published` or `archived`. Only `published` can be public. |
| Approved for publication | `approved` | off | Must be on for public visibility. |
| Publish at (your local time) | `publish_at` | blank → `null` | Must be non-null and due for public visibility. Entered in browser local time and converted to UTC. |

There is no client-side “published + approved + blank time” blocker in the career editor (unlike the profile and site-settings forms). You can save that combination; it simply stays hidden.

## A. Organizations

| UI label | Field | Required | Type / limit | Backend rule | Public effect |
| --- | --- | --- | --- | --- | --- |
| Name | `name` | Yes | Text, 200 | Non-blank after trim | Issuer/employer/school name used by linked entries and the public organizations data. |
| Slug | `slug` | Yes | Text, 120 | Unique per profile | Identity for the organization; not a public page of its own. |
| Website | `website` | No | Text, 500 | Must be an HTTP(S) URL | External link when the organization is public. |
| Description | `description` | No | Multiline | Text | Public description where the organization is shown. |

Organizations are **not** included in the public career payload directly. They are resolved into the `organization` / `issuer` field of education, experience and credentials. A linked organization is only named publicly when the organization record itself is public (published, approved and due); otherwise the public serializer falls back to the plain-text `organization_name` / `issuer_name`. This is why an entry can show an employer name while the organization row is still a draft.

Creating an organization first is optional. You can type a plain-text name on the entry instead.

## B. Education

| UI label | Field | Required | Type / limit | Backend rule | Public effect |
| --- | --- | --- | --- | --- | --- |
| Linked organization | `organization` | No | Select | Must belong to the same profile; blank means “use a plain-text name instead” | Resolved to a public organization name if that organization is public. |
| Plain-text institution name | `organization_name` | No | Text, 200 | — | Fallback institution name when no public organization is linked. |
| Slug | `slug` | Yes | Text, 120 | Unique per profile | Anchor/anchor id on the education page. |
| Qualification | `degree` | Yes | Text, 200 | Non-blank | Main heading. |
| Field of study | `field_of_study` | No | Text, 200 | — | Sub-heading line. |
| Location | `location` | No | Text, 200 | — | Sub-heading line. |
| Summary | `summary` | No | Multiline | Text | Narrative paragraph. |
| Achievements (one per line) | `achievements` | No | 20 lines max, 500 chars each | List validation; blank lines removed | Bulleted list. |
| Currently studying | `is_current` | No | Checkbox | When on, **no end date** is allowed | Shows “Current” badge. |
| Verified URL | `verified_url` | No | Text, 500 | HTTP(S), no embedded credentials | “Institution record” link. |
| Start precision / year / month / day | `start_*` | Yes (precision) | Select + numbers | Start precision required; components must match precision; year 1–9999; month 1–12; real day | Date range label. |
| End precision / year / month / day | `end_*` | No | Select + numbers | Optional; components must match precision; end cannot precede start | Date range label; end date omitted for current entries. |
| Attached media | `media_asset_id` | No | Media library | Asset must be `ready`; if the item is public when saved, the asset must also be public | Evidence image on the public education entry. |

Additional rules:

- The month and day inputs are disabled unless the corresponding precision is `month` or `day`. Changing precision clears year/month/day in the form.
- The end-date fields are disabled while **Currently studying** is checked.
- `degree` is required even if an organization is linked.
- Deleting/archiving an organization that is linked to education is blocked by `PROTECT` at the database level; archive the organization instead of deleting (Studio only archives anyway).

## C. Experience

| UI label | Field | Required | Type / limit | Backend rule | Public effect |
| --- | --- | --- | --- | --- | --- |
| Linked organization | `organization` | No | Select | Same profile; blank allowed | Resolved public organization name. |
| Plain-text organization name | `organization_name` | No | Text, 200 | — | Fallback employer name. |
| Slug | `slug` | Yes | Text, 120 | Unique per profile | Anchor on the experience page. |
| Role | `role` | Yes | Text, 200 | Non-blank | Main heading. |
| Employment type | `employment_type` | No | Text, 80 | — | Inline after organization. |
| Location | `location` | No | Text, 200 | — | Inline after type. |
| Summary | `summary` | No | Multiline | Text | Narrative paragraph. |
| Achievements (one per line) | `achievements` | No | 20 × 500 | List validation | Bulleted list. |
| Current role | `is_current` | No | Checkbox | No end date allowed | “Current” badge. |
| Confidential — redact all identifying details publicly | `is_confidential` | No | Checkbox | — | Public output becomes `role: "Confidential experience"`, `is_redacted: true`; organization, location, summary, achievements, verified URL, skills and media are stripped. |
| Private source note | `confidential_note` | No | Multiline | Text | **Never** in public output. Use for why it is confidential or where the evidence is. |
| Verified URL | `verified_url` | No | Text, 500 | HTTP(S), no credentials | “Verification record” link when not confidential. |
| Related skills | `skills` | No | Multi-select | Every skill must belong to the same profile | Skill tags on the entry. |
| Start / end dates | `start_*`, `end_*` | Start precision yes | Select + numbers | Same partial-date rules; no end for current; end not before start | Date range. |
| Attached media | `media_asset_id` | No | Media library | Ready asset; public item requires public asset | Evidence image. |

### Confidential experience behaviour

- `is_confidential` does not hide the entry. It keeps the entry visible but redacts identifying content. The public page shows “Details withheld” and a standard explanation.
- If you want the role entirely absent, archive it or leave it unpublished.
- The private note is never serialized publicly, but it is returned by the admin API (`GET /api/v1/admin/career/experiences`). Treat it as private editorial data, not as a secret vault.

### Overlap warning

The experience list reports `overlapping_ids` when two experiences' stated date ranges overlap. The check uses the precision bounds: a year-only start means 1 January, a year-only end means 31 December, a month precision expands to the month's first/last day. Overlaps are a **warning only**; saving is not blocked. This is useful for catching accidental double-employment, but part-time or concurrent roles legitimately overlap.

## D. Skill groups

| UI label | Field | Required | Type / limit | Backend rule | Public effect |
| --- | --- | --- | --- | --- | --- |
| Group name | `name` | Yes | Text, 160 | Non-blank | Group heading on the skills page. |
| Slug | `slug` | Yes | Text, 120 | Unique per profile | Anchor id. |
| Description | `description` | No | Multiline | Text | Paragraph under the heading. |
| Position | `position` | No | Number, ≥ 0 | Default 0 | Order among groups (ascending, then id). |

A group with no public skills still appears in the career JSON but will not add the “Skills” navigation item. Publish at least one skill in the group.

## E. Skills

| UI label | Field | Required | Type / limit | Backend rule | Public effect |
| --- | --- | --- | --- | --- | --- |
| Group | `group` | Yes | Select | **Required**; must belong to the same profile | The group the skill is listed under. |
| Skill name | `name` | Yes | Text, 160 | Non-blank | Skill tag. |
| Slug | `slug` | Yes | Text, 120 | Unique per profile | Stable identifier. |
| Description | `description` | No | Multiline | Text | Optional detail. |
| Position | `position` | No | Number, ≥ 0 | Default 0 | Order within the group. |
| Featured | `is_featured` | No | Checkbox | — | Passed through the public skill serializer; the current public skills page renders the tag list without a separate featured treatment, so treat this as metadata for future use. |

**Gotcha:** the UI does not visually mark the group as required. A blank group returns `400` (“Please check the submitted fields.”) because the backend field is non-nullable. Create a skill group first.

## F. Certifications (credentials)

| UI label | Field | Required | Type / limit | Backend rule | Public effect |
| --- | --- | --- | --- | --- | --- |
| Linked organization | `organization` | No | Select | Same profile; blank allowed | Used as the issuer when the organization is public. |
| Plain-text issuer name | `issuer_name` | No | Text, 200 | — | Fallback issuer. One of organization or issuer name is effectively needed for a sensible public label. |
| Credential title | `title` | Yes | Text, 200 | Non-blank | Main heading. |
| Slug | `slug` | Yes | Text, 120 | Unique per profile | Anchor on the certifications page. |
| Credential ID | `credential_id` | No | Text, 200 | — | Shown where the credential UI supports it. |
| Type | `credential_type` | No | Text, 80 | — | Inline after issuer. |
| Description | `description` | No | Multiline | Text | Paragraph. |
| Evidence (one per line) | `achievements` | No | 20 × 500 | List validation, labelled “Evidence” | Evidence list. |
| Verification | `verification_status` | No | Select: Unverified / Verified with URL | One of `unverified`, `verified` | A “Verified” badge when verified. |
| Verified URL | `verified_url` | No | Text, 500 | HTTP(S), no credentials | Public link **only when** verification status is `verified`; the serializer returns `null` otherwise. |
| Related skills | `skills` | No | Multi-select | Same profile | Skill tags. |
| Issued precision / year / month / day | `issued_*` | Yes (precision) | Select + numbers | Issue precision **required**; components must match | “Issued YYYY-MM” label. |
| Expires precision / year / month / day | `expires_*` | No | Select + numbers | Optional; expiry cannot precede issue | Expiry label where supported. |
| Attached media | `media_asset_id` | No | Media library | Ready **image**; role `certificate`; public item requires public asset | Certificate image in the gallery. |

Notes:

- The model does **not** require `verified_url` when the status is verified. The UI lets you save “Verified with URL” with a blank URL; the public API then returns no link and shows the badge. The import path is stricter and rejects verified credentials without a URL.
- A certificate asset must be an image (`resource_type=image`), not just any ready asset.
- Expiry must be after issue when both are present; equal dates are allowed.

## G. Date rules, in one place

All career dates are **calendar precision**, not timestamps. There is no timezone on them.

- Precision choices: Undated, Year only, Year and month, Full date.
- Education and experience **require** a start precision. Credentials **require** an issued precision.
- End / expiry is optional.
- When precision is year: year required; month and day must be empty.
- When precision is month: year and month required; day empty.
- When precision is day: year, month and day required and must be a real date.
- If precision is empty, all components must be empty.
- Current role/study cannot have any end date.
- End cannot precede start; expiry cannot precede issue.
- Public sorting uses the start/issued bounds descending, so newest first.

## H. Credential import

The Import tab switches to Certifications and shows a JSON box plus two buttons:

- **Validate without creating** (`dry_run: true`)
- **Import private drafts** (`dry_run: false`)

The request is `POST /api/studio/career/import` → `/api/v1/admin/career/credentials/import` with `{profile, credentials, dry_run}`.

### Accepted JSON shape

A list of at most 500 objects. Allowed keys per object:

```json
[
  {
    "title": "Example certification",
    "slug": "example-certification",
    "issuer": "example-org-slug",
    "issuer_name": "Example Issuer",
    "credential_id": "ABC-123",
    "credential_type": "Professional certificate",
    "description": "What it covers.",
    "issued": { "precision": "year", "year": 2024 },
    "expires": { "precision": "day", "year": 2027, "month": 6, "day": 30 },
    "verified_url": "https://example.com/verify/ABC-123",
    "verification_status": "verified",
    "evidence": ["Completed the assessed programme."],
    "skills": ["example-skill-slug"]
  }
]
```

Rules:

- `title` required, max 200.
- `slug` optional; if absent it is generated with `slugify(title)`. Must be ≤ 120 and alphanumeric/hyphen/underscore.
- Duplicate slugs inside the batch or against existing credentials for the profile are **skipped**, not errors.
- `issuer` must match an existing organization slug for the profile; unknown issuer is an error.
- `issuer_name` is required if no organization is supplied.
- `issued` is required and must be an object with a precision and matching components.
- `expires` is optional but must be valid if present.
- `verified_url` must be credential-free HTTP(S).
- `verification_status` must be `unverified` or `verified`; verified requires a URL in the import path.
- `evidence` is a list of at most 20 strings of at most 500 characters.
- `skills` is a list of existing skill slugs for the profile; unknown skills are errors.
- Unknown keys are rejected.
- Imported credentials are always `draft`, `approved=false`, `publish_at=null`. Nothing is published automatically.
- The operation is atomic: a validation error in any entry fails the whole request and creates nothing.

## I. Public career output and pages

Public endpoint: `GET /api/v1/public/career/<slug>` (and `/resume/<slug>`, `/resume/<slug>/pdf`).

It returns only when the profile **and** site settings are public. The payload contains:

- `experiences`, `education`, `skill_groups`, `credentials`;
- `navigation` derived from what is actually public;
- display name and headline.

Public pages:

| Page | Component mode | Gate |
| --- | --- | --- |
| `/experience` | `experience` | `experience` in navigation. |
| `/education` | `education` | `education` in navigation. |
| `/skills` | `skills` | `skills` in navigation. |
| `/certifications` | `certifications` | `certifications` in navigation. |
| `/resume` | `resume` | `resume` in navigation; also requires `show_resume`. |

If the section is not in the navigation, the page shows “This section is not available right now.” If nothing has been published, it shows “No approved … have been published yet.”

Public ordering:

- Experiences, education and credentials: newest start/issued first.
- Skill groups: `position`, then id.
- Skills within a group: public skills filtered to the group, ordered by `position`, then id.

### Navigation rules

- `experience` appears when at least one experience is public.
- `education` appears when at least one education entry is public.
- `skills` appears when at least one public skill exists in a public group.
- `certifications` appears when at least one credential is public.
- `resume` appears when `show_resume` is on and at least one of experience, education, a skill group or a credential is public. The career payload counts any public group; the site navigation helper counts skills only when the group contains a public skill, and it also counts public writing. In the rare “public empty group” case, the career page may offer Résumé while the site menu does not.

## J. Filled-in examples (fictional)

### Organization

| Field | Example |
| --- | --- |
| Name | `Northwind Labs` |
| Slug | `northwind-labs` |
| Website | `https://example.com` |
| Description | `Product engineering studio.` |

### Education

| Field | Example |
| --- | --- |
| Linked organization | `Northwind Labs` or blank |
| Plain-text institution name | `Example University` |
| Slug | `example-university-bsc` |
| Qualification | `BSc Computer Science` |
| Field of study | `Computer Science` |
| Location | `Lagos, Nigeria` |
| Summary | `Focused on distributed systems and human-computer interaction.` |
| Achievements | `First-class honours` / `Final-year project on offline-first sync` |
| Currently studying | Off |
| Start | `month`, 2018, 9 |
| End | `month`, 2022, 7 |
| Status / approved / publish time | `published` / on / a past or current time |

### Experience

| Field | Example |
| --- | --- |
| Plain-text organization name | `Northwind Labs` |
| Slug | `senior-software-engineer` |
| Role | `Senior Software Engineer` |
| Employment type | `Full-time` |
| Location | `Remote` |
| Summary | `Led the platform reliability workstream.` |
| Achievements | `Cut p95 latency by 40%.` / `Mentored four engineers.` |
| Current role | On (leave end blank) |
| Confidential | Off |
| Start | `month`, 2022, 8 |
| End | blank |
| Status / approved / publish time | `published` / on / due |

### Skill group and skill

| Field | Example |
| --- | --- |
| Group name | `Backend` |
| Group slug | `backend` |
| Group description | `Server-side systems and data.` |
| Skill name | `Django` |
| Skill slug | `django` |
| Featured | Off |
| Status / approved / publish time | `published` / on / due on both group and skill |

### Credential

| Field | Example |
| --- | --- |
| Plain-text issuer name | `Example Cloud Academy` |
| Credential title | `Certified Cloud Practitioner` |
| Slug | `certified-cloud-practitioner` |
| Credential ID | `ABC-123` |
| Type | `Professional certificate` |
| Evidence | `Passed the proctored exam.` |
| Verification | `Verified with URL` |
| Verified URL | `https://example.com/verify/ABC-123` |
| Issued | `month`, 2024, 3 |
| Expires | `month`, 2027, 3 |
| Status / approved / publish time | `published` / on / due |
