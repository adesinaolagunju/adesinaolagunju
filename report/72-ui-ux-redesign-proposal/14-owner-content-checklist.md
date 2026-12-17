# 14 — Owner checklist: content improvements you can make now in the Studio

These come from reading the database. They need **no code**, only edits in the Studio. Each one makes the current site look better immediately.

## A. Fix now (visible problems)

- [ ] **Publish the case-study sections.** All 16 sections (Problem, Solution, Architecture, Engineering decisions, Outcomes, Lessons) of AiCE, Pan-African Report, AdeFinance and Sweet Layers are **drafts**, so the case-study pages look empty. Élané Boutique has no sections yet.
- [ ] **Rename the gallery photo "HDR"** to something meaningful, for example "Matriculation day at OAU, 2019".
- [ ] **Fix the typo "Qoute"** in the Soyinka image caption ("Soyinka Qoute" → "Soyinka quote"; also "Qoutation").
- [ ] **Replace the article cover** for "Why AiCE Teaches African History" with an image at least 1200 px wide (the current one is 554 px and looks blurry).
- [ ] **Add covers to the other two articles.**

## B. Tidy the data

- [ ] **Merge duplicate organisations** (22 rows). The older rows 1–7 have the role inside the name, for example "SabiWay — Backend Developer", "ALX Africa", "African Institute … — Founder, Administrator & Instructor". The newer rows ("SabiWay", "ALX", "African Institute for Computing Excellence (AiCE)") are the clean ones. Some old rows are still linked (education uses "Obafemi Awolowo University, Ile-Ife" and "ALX Africa"), so delete only the unlinked ones until a merge tool exists.
- [ ] **Remove the 5 debug profiles** (`dbg1`, `dbg2`, `dbg-date`, `dbg-date2`, `dbg-date3`). They are drafts and invisible, but they clutter the data. This needs a developer or the future Danger-zone screen; it is not possible in the Studio today.
- [ ] **Skill group "Technologies"** holds "Python (Django)", which duplicates "Python" and "Django". Move or remove it, then delete the empty group.
- [ ] **Education row "Skill — Frontend and Backend specialisations" (ALX).** It is really a programme. Consider a qualification such as "Software Engineering programme (Frontend and Backend specialisations)".
- [ ] **OAU organisation description** still says "add dates only after resolving the graduation-year discrepancy". This is an internal note and should not be in a public description.
- [ ] **Organisation descriptions with hard line breaks** (copied from a PDF: "translating Figma\ndesigns into…"). Remove the line breaks.
- [ ] **Values:** the single "Value" row contains six values joined by `·`. Make one row per value (Intellectual independence, Technological excellence, Education and access, African agency, Integrity, Service), so each can get its own card and icon later.
- [ ] **Service deliverables** are one line joined by `·`. Put one deliverable per line.

## C. Add to make the site stronger

- [ ] **Mark 6–10 skills as "featured"** (none are). These drive the home page and service cards.
- [ ] **Add metrics to case studies** (none exist), for example "18-week programme", "47 sources, 80 feeds", "3 certified graduates". Only verified numbers.
- [ ] **Add screenshots to case studies** (Project images: none exist). Three or four per project, at least 1600 px wide.
- [ ] **Add images and links to initiatives and programmes** (AiCE logo, cohort photo, "Apply" link).
- [ ] **Add portraits or book covers to influences** once the field exists, and links to the books.
- [ ] **Turn on the résumé download** in Contact & display once the Experience page loads again (`show_resume` is off).
- [ ] **Collect 3–5 testimonials** (colleagues at SabiWay, INFRA-TECH, Ajobabalaje, AiCE students), with written permission, ready for the Testimonial feature.
- [ ] **Add organisation logos** (ALX, OAU, 3MTT, IBM, Microsoft, McKinsey, GitHub …) when the logo field exists. Only use them where you actually worked or studied there, or earned a certificate from them.
- [ ] **Write a short (50-word) and a long bio** for the future Press kit and About hero.
- [ ] **Add more gallery albums** (Teaching, Community, Events, Life) with real photos. The gallery has 2 photos today.
- [ ] Optional: **speaking events or media appearances**, if any, so the Speaking page can exist.
