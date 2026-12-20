/**
 * The Studio map (phase R8): grouped, with an icon per screen. Used by the sidebar, the mobile drawer, the top bar
 * title and the command palette. URLs never change; only the grouping and icons are new.
 */
import {
  BarChart3, BookOpen, Briefcase, FileText, FolderKanban, Home, Image as ImageIcon, Inbox, Layers, LayoutTemplate, Link2, Lightbulb, Mic,
  Palette, PanelsTopLeft, PenLine, Quote, Settings, Sparkles, ToggleRight, Type, User, Wrench, type LucideIcon,
} from "lucide-react";

export type StudioNavItem = { label: string; href: string; icon: LucideIcon; badge?: "inbox"; keywords?: string };
export type StudioNavGroup = { group?: string; items: StudioNavItem[] };

export const STUDIO_NAV: StudioNavGroup[] = [
  { items: [
    { label: "Dashboard", href: "/admin/dashboard", icon: Home, keywords: "home overview status" },
    { label: "Inbox", href: "/admin/inbox", icon: Inbox, badge: "inbox", keywords: "messages contact enquiries" },
  ] },
  { group: "Content", items: [
    { label: "Profile", href: "/admin/profile", icon: User, keywords: "bio portrait story about contact social" },
    { label: "Experience", href: "/admin/experience", icon: Briefcase, keywords: "career roles education skills certificates credentials resume" },
    { label: "Work", href: "/admin/work", icon: FolderKanban, keywords: "case studies portfolio projects" },
    { label: "Services", href: "/admin/services", icon: Wrench, keywords: "pricing offers" },
    // Phase R10: shown on the site only when switched on in Site ▸ Features.
    { label: "Testimonials", href: "/admin/testimonials", icon: Quote, keywords: "reviews quotes clients" },
  ] },
  { group: "Publish", items: [
    { label: "Insights", href: "/admin/insights", icon: PenLine, keywords: "articles blog writing posts" },
    { label: "Initiatives", href: "/admin/initiatives", icon: Lightbulb, keywords: "impact programmes teaching" },
    { label: "Speaking", href: "/admin/speaking", icon: Mic, keywords: "talks topics" },
    { label: "Library", href: "/admin/library", icon: BookOpen, keywords: "books quotes reading" },
    { label: "Gallery", href: "/admin/gallery", icon: ImageIcon, keywords: "photos albums" },
    // Phase R10 part 2: stats, How I work, FAQ, awards and languages.
    { label: "More content", href: "/admin/more", icon: Layers, keywords: "stats faq awards languages steps" },
  ] },
  { group: "Site", items: [
    { label: "Appearance", href: "/admin/appearance", icon: Palette, keywords: "theme colours fonts dark mode brand" },
    { label: "Home page", href: "/admin/home-page", icon: LayoutTemplate, keywords: "sections blocks hero builder" },
    { label: "Header & footer", href: "/admin/header-footer", icon: PanelsTopLeft, keywords: "menu navigation availability" },
    { label: "Site text", href: "/admin/site-text", icon: Type, keywords: "labels wording copy buttons" },
    { label: "Pages", href: "/admin/pages", icon: FileText, keywords: "now uses press privacy" },
    { label: "Links page", href: "/admin/links", icon: Link2, keywords: "link in bio" },
    { label: "Features", href: "/admin/features", icon: ToggleRight, keywords: "switches optional sections" },
  ] },
  { items: [
    { label: "Media", href: "/admin/media", icon: Sparkles, keywords: "images uploads library files" },
    { label: "Settings", href: "/admin/settings", icon: Settings, keywords: "account security privacy stats analytics import export backup linkedin json resume profiles primary domain email notifications" },
  ] },
];

export const STUDIO_NAV_ITEMS: StudioNavItem[] = STUDIO_NAV.flatMap((group) => group.items);

/** Quick create entries for the command palette (screens that open straight into a new item). */
export const QUICK_CREATE: { label: string; href: string; icon: LucideIcon }[] = [
  { label: "New article", href: "/admin/insights/new", icon: PenLine },
  { label: "New case study", href: "/admin/work/new", icon: FolderKanban },
  { label: "Upload images", href: "/admin/media", icon: ImageIcon },
];

/** Extra destinations reachable from the palette (tabs of a screen). */
export const STUDIO_SHORTCUTS: { label: string; href: string; icon: LucideIcon; keywords?: string }[] = [
  { label: "Site statistics", href: "/admin/settings?tab=stats", icon: BarChart3, keywords: "analytics views" },
  { label: "Security and two-step sign-in", href: "/admin/settings?tab=security", icon: Settings, keywords: "2fa password sessions" },
  { label: "Certificates", href: "/admin/experience?tab=credentials", icon: Briefcase, keywords: "credentials" },
  { label: "Skills", href: "/admin/experience?tab=skills", icon: Briefcase },
  { label: "Components in your theme", href: "/admin/design-system", icon: Palette, keywords: "design system preview" },
];

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** The screen the path belongs to (longest match), for the top bar title. */
export function currentScreen(pathname: string): StudioNavItem | null {
  return STUDIO_NAV_ITEMS.filter((item) => isActive(pathname, item.href)).sort((a, b) => b.href.length - a.href.length)[0] ?? null;
}

type Searchable = { label: string; keywords?: string[] };
/**
 * Command palette matching (phase R8): every word typed must start a word of the label or a keyword. Label matches
 * come before keyword-only matches. Stricter than cmdk's fuzzy score, which ranked "Testimonials" first for "new".
 */
export function matchCommands<T extends Searchable>(items: T[], query: string): T[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return items;
  const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const scored = items.map((item, index) => {
    const label = words(item.label);
    const extra = (item.keywords ?? []).flatMap(words);
    let score = 0;
    for (const term of terms) {
      if (label.some((word) => word.startsWith(term))) score += 2;
      else if (extra.some((word) => word.startsWith(term))) score += 1;
      else return null;
    }
    return { item, score, index };
  }).filter((entry): entry is { item: T; score: number; index: number } => entry !== null);
  return scored.sort((a, b) => b.score - a.score || a.index - b.index).map((entry) => entry.item);
}
