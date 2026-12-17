# 10 — New sections, content types and fields to add

Each item lists **why**, **where it appears**, and the **fields**. Priority: **P1** = strong value for a professional brand, **P2** = valuable, **P3** = nice to have.

## 1. New fields on existing models

| Model | New fields | Why | Priority |
|---|---|---|---|
| `SiteProfile` | `first_name`, `pronouns` (optional), `tagline_rotating_words` (list), `short_bio` (50 words), `long_bio` (rich), `location_city`, `country`, `time_zone`, `availability_status`, `availability_text`, `open_to` (remote/hybrid/relocation/freelance/full-time), `years_experience` (owner-entered), `signature` (image), `cover_image`, `intro_video_url` | Hero, quick facts, press kit, availability pill, local time | P1 |
| `SiteProfile` | `languages` → better as `Language` rows (below) | Résumé | P2 |
| `SocialLink` | `platform`, `handle`, placement flags, `is_primary`, `follower_count` | Icon buttons (file 04) | **P1** |
| `SiteSettings` | `phone_number` + `show_phone`, `whatsapp_message`, `booking_url`, `response_time_text`, `resume_file` (uploaded PDF, as an alternative to the generated one) | Contact page, CTAs | P1 |
| `CareerOrganization` | `logo` (MediaAsset), `industry`, `location`, `is_hidden` | Logo wall, experience cards | **P1** |
| `Experience` | `work_mode` (onsite/remote/hybrid), `team_size`, `related_projects` (M2M Project) | Richer role cards | P2 |
| `IdentitySection` (chapter) | `period_label` ("2005–2013"), `image`, `pull_quote` | About page chapter cards | P1 |
| `IdentitySection` (milestone) | `category` (education/career/founding/award/personal), `icon`, `image`, `link_url` | Visual timeline | P2 |
| `IdentitySection` (value, pillar) | `icon` | Icon cards. Store each value as its own row. | P1 |
| `Skill` | `logo_key` (built-in tech logo), `years`, `level` (learning/working/expert, optional and honest), `url` | Skill chips with logos | P2 |
| `Project` | `team_size`, `platforms`, `status` (live/archived/in progress), `device_frame` (browser/phone/none), `accent_color` (per-project colour on its page), `testimonial` (FK) | Case-study facts bar, cards | P1 |
| `ProjectSection` | `inherit_publication` (default true), `image`, `callout` | Fixes empty case studies | **P1** |
| `Article` | `series` (FK), `cover_style` (image/auto), `canonical source` (exists), `featured_quote` | Series navigation, auto covers | P2 |
| `Influence` | `kind` (person/book/organisation/quote), `image`, `quote`, `years_active` | Library page with portraits | P2 |
| `Service` | `icon`, `price_from`, `currency`, `price_unit` (project/hour/day/month), `price_note`, `duration_text`, `faq` (M2M FAQ), `deliverables` → list rows | Services cards with pricing | P1 |
| `Initiative` / `Programme` | `logo`, `cover`, `metrics` (rows: label, value, verified), `apply_url`, `status_text` | Impact page | P2 |
| `GalleryEntry` | `taken_at` from EXIF, `people_tagged` (text), `is_featured_on_home` | Gallery strip | P3 |
| `ContactMessage` | `phone` (optional), `budget_range`, `timeline`, `source_page`, `label` | Better leads, inbox labels | P2 |

## 2. New content types

### P1
| Type | Fields | Shown on |
|---|---|---|
| **Testimonial** | `author_name`, `author_role`, `author_company`, `author_photo`, `author_url` (LinkedIn), `quote`, `rating` (optional), `relationship` (client/colleague/manager/student), `project` (FK, optional), `service` (FK, optional), `date`, `verified` (owner confirms they have written permission), publication fields | Home, Services, Case studies, Résumé |
| **Stat** (home stats band) | `label`, `value`, `suffix` ("+", "%"), `icon`, `source_note` (private), `verified`, `position` | Home, Impact |
| **FAQ** | `question`, `answer` (rich), `scope` (general/services/contact/speaking), `position` | Services, Contact, Speaking |
| **ProcessStep** | `title`, `description`, `icon`, `position` | Services ("How I work") |
| **HomeSection / NavigationItem / SiteCopy / SitePage / SiteTheme** | see files 03 and 09 | Whole site |
| **Redirect** | `from_path`, `to_path`, `permanent`, `hits` | SEO safety when slugs or pages change |

### P2
| Type | Fields | Shown on |
|---|---|---|
| **Award / Honour** | `title`, `issuer`, `date`, `description`, `url`, `image` | Résumé, Home stats |
| **Language** | `name`, `proficiency` (native/fluent/professional/conversational/basic) | Résumé, About quick facts (for example Yoruba, English) |
| **Volunteering** | same shape as Experience (org, role, dates, summary) | Résumé |
| **Publication / Research** | `title`, `venue`, `date`, `url`, `doi`, `co_authors`, `abstract` | Résumé, Library |
| **Talk** (extend `SpeakingEvent`) | `event_name`, `event_url`, `date`, `city`, `online`, `slides_url`, `video_url`, `audience_size`, `topic` (FK) | Speaking |
| **SpeakingTopic** | `title`, `summary`, `formats` (talk/workshop/panel), `duration` | Speaking |
| **LinkPageItem** | `title`, `url`, `icon`, `highlight`, `starts_at`, `ends_at`, `position` | /links |
| **Book** (or `Influence.kind=book`) | `title`, `author`, `cover`, `status` (reading/read/want), `rating`, `note`, `url` | Library |
| **Series** (articles) | `title`, `slug`, `description`, `cover` | Insights |
| **Partner / Client logo** | `name`, `logo`, `url`, `kind` (client/partner/employer/featured-in) | Home logo wall, Press |

### P3
| Type | Fields | Shown on |
|---|---|---|
| **Video** | `title`, `youtube_id`/`vimeo_id`, `description`, `duration`, `thumbnail` | Media page, Home video block |
| **Podcast episode / appearance** | `show`, `episode`, `url`, `date`, `embed` | Speaking |
| **Course / Resource for sale or free** | `title`, `price`, `checkout_url` (Selar/Gumroad/Paystack link), `cover`, `description` | Impact or Shop |
| **Event** (upcoming) | `title`, `date`, `location`, `rsvp_url` | Home "Upcoming" strip |
| **Quote** | `text`, `author`, `source`, `image` (optional) | Home, Library. Replaces quote images in the gallery (accessibility and search) |
| **Achievement badge / counter on GitHub** | via public GitHub API (cached daily): repos, stars, contribution graph | Home "Open source" block |
| **Guestbook / endorsements** | moderated messages from visitors | Community page |

## 3. Computed (no data entry) features

- **Years of experience** from the earliest professional role (shown only if the owner enables it).
- **"Used in N projects"** per skill from existing M2M relations.
- **Reading time and word count** (already computed for articles).
- **Profile strength** (file 08).
- **Last updated** dates on Now, Résumé and Uses.
- **Auto cover images** for articles and projects without images, using the existing `app/og/[kind]/[slug]` generator.

## 4. Things deliberately **not** proposed

- Skill percentage bars ("Python 85%"). They are unverifiable and look unprofessional; the "verified facts only" rule of this project argues against them.
- Visitor comments on articles (moderation and spam cost). Use "Reply by email / discuss on LinkedIn" links instead.
- Re-adding the full newsletter system that was removed in phase 1. A Substack/Buttondown link is enough unless the owner asks otherwise.
- Fake or sample testimonials. Testimonials need written permission (the `verified` flag records that the owner has it).
