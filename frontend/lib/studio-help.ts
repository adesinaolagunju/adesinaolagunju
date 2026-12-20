/**
 * Phase R11 part 3: in-app help. The "?" in the Studio top bar explains the current screen in plain words: what it is
 * for, where it appears on the public site, and a few tips. Keyed by the screen's address in ``STUDIO_NAV``; a unit
 * test checks every screen has an entry.
 */
export type StudioHelp = {
  summary: string;
  /** Public pages where this content shows. Empty for Studio-only screens. */
  appears: { label: string; href: string }[];
  tips: string[];
};

export const STUDIO_HELP: Record<string, StudioHelp> = {
  "/admin/dashboard": {
    summary: "Your starting point: what needs attention, recent messages and how complete your profile is.",
    appears: [],
    tips: ["Only you can see the Studio. Nothing here is public until you publish it.", "Press Ctrl K (⌘ K on a Mac) to jump to any screen."],
  },
  "/admin/inbox": {
    summary: "Messages people send through your contact form.",
    appears: [{ label: "Contact page form", href: "/contact" }],
    tips: ["Messages are kept here even when email is not set up.", "Choose where new messages are emailed in Settings › Site."],
  },
  "/admin/profile": {
    summary: "Who you are: name, headline, portrait, your story, contact details and social profiles.",
    appears: [{ label: "Home page introduction", href: "/" }, { label: "About page", href: "/about" }, { label: "Contact page", href: "/contact" }],
    tips: ["Your profile must be published for the site to show anything.", "Social profiles also appear in the footer and on the Links page."],
  },
  "/admin/experience": {
    summary: "Your roles, education, skills and certificates: the timeline and your résumé.",
    appears: [{ label: "Experience page", href: "/experience" }, { label: "Résumé PDF", href: "/resume.pdf" }],
    tips: ["Each item starts as a draft. Publish it to show it.", "Import from LinkedIn or JSON Resume in Settings › Import."],
  },
  "/admin/work": {
    summary: "Case studies of projects you are proud of: the problem, what you did and the results.",
    appears: [{ label: "Work page", href: "/work" }, { label: "Home page (featured work)", href: "/" }],
    tips: ["Mark a case study as featured to show it on the home page.", "Add a cover image so it stands out in lists."],
  },
  "/admin/services": {
    summary: "What people can hire you for.",
    appears: [{ label: "Services page", href: "/services" }],
    tips: ["Prices show only when “Service prices” is switched on in Features."],
  },
  "/admin/testimonials": {
    summary: "Quotes from clients, colleagues and students.",
    appears: [{ label: "Home page", href: "/" }, { label: "Services page", href: "/services" }],
    tips: ["Shown only when “Testimonials” is switched on in Features.", "Only publish quotes the person agreed to share."],
  },
  "/admin/insights": {
    summary: "Articles and notes you write.",
    appears: [{ label: "Insights page", href: "/insights" }, { label: "Home page (latest insights)", href: "/" }],
    tips: ["Schedule an article by choosing a publish time.", "Published articles are also in your RSS feed."],
  },
  "/admin/initiatives": {
    summary: "Programmes, communities and causes you lead or support.",
    appears: [{ label: "Initiatives page", href: "/initiatives" }],
    tips: ["Use the stage to show whether an initiative is active or finished."],
  },
  "/admin/speaking": {
    summary: "Talks you have given and topics you speak about.",
    appears: [{ label: "Speaking page", href: "/speaking" }],
    tips: ["The page is shown only when “Speaking page” is switched on in Features."],
  },
  "/admin/library": {
    summary: "Books you are reading, have read or recommend, and favourite quotes.",
    appears: [{ label: "Library page", href: "/library" }],
    tips: ["The page is shown only when “Library page” is switched on in Features."],
  },
  "/admin/gallery": {
    summary: "Photos and albums.",
    appears: [{ label: "Gallery page", href: "/gallery" }],
    tips: ["Write alt text for every photo so everyone can enjoy it.", "Photos must be public in Media to appear."],
  },
  "/admin/more": {
    summary: "Smaller pieces: stats, how you work, FAQ, awards and languages.",
    appears: [{ label: "Home page (stats)", href: "/" }, { label: "Services page (FAQ)", href: "/services" }, { label: "Experience page (awards, languages)", href: "/experience" }],
    tips: ["FAQ, awards and languages show only when switched on in Features."],
  },
  "/admin/appearance": {
    summary: "Your colours, fonts and dark mode.",
    appears: [{ label: "Every public page", href: "/" }],
    tips: ["Colour choices are checked for readable contrast before you can publish them.", "You can restore an earlier theme."],
  },
  "/admin/home-page": {
    summary: "Which blocks your home page shows, in what order, with what titles.",
    appears: [{ label: "Home page", href: "/" }],
    tips: ["Start from a preset, then turn blocks on or off and move them up or down."],
  },
  "/admin/header-footer": {
    summary: "The menu at the top of every page, the footer, and your availability badge.",
    appears: [{ label: "Every public page", href: "/" }],
    tips: ["Keep the menu short: five or six items read best on phones."],
  },
  "/admin/site-text": {
    summary: "The wording of buttons, labels and headings across the site.",
    appears: [{ label: "Every public page", href: "/" }],
    tips: ["Leave a field empty to use the default wording."],
  },
  "/admin/pages": {
    summary: "Simple pages: Now, Uses, Press and your privacy notice.",
    appears: [{ label: "Now page", href: "/now" }, { label: "Uses page", href: "/uses" }, { label: "Press page", href: "/press" }, { label: "Privacy page", href: "/privacy" }],
    tips: ["Update the Now page every few months so visitors know what you are focused on."],
  },
  "/admin/links": {
    summary: "A page of big buttons for your Instagram or TikTok bio.",
    appears: [{ label: "Links page", href: "/links" }],
    tips: ["The page is shown only when “Links page” is switched on in Features."],
  },
  "/admin/features": {
    summary: "Switches for optional sections: testimonials, prices, FAQ, awards, languages, speaking, library and the links page.",
    appears: [],
    tips: ["Everything starts off. Switch a section on when you have content for it."],
  },
  "/admin/media": {
    summary: "Every image you have uploaded, with alt text and where it is used.",
    appears: [],
    tips: ["Images are resized and optimised automatically.", "An image used on the site cannot be deleted until it is removed there."],
  },
  "/admin/settings": {
    summary: "Your account, security, statistics, privacy, import and export, and site settings.",
    appears: [],
    tips: ["Turn on two-factor sign-in in Security.", "Export everything regularly as a backup."],
  },
};

export function helpFor(href: string | undefined): StudioHelp | null {
  return href ? STUDIO_HELP[href] ?? null : null;
}
