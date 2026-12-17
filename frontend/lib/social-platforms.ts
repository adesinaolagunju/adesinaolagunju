/**
 * Icons and names for the social platforms the Studio offers (phase R2). The keys match `PLATFORMS` in
 * backend/core/social_platforms.py (a backend test compares the two lists). Brand marks come from Simple Icons (CC0);
 * platforms Simple Icons does not carry use a neutral Lucide symbol, and LinkedIn uses a plain "in" monogram drawn
 * for this site. Brand marks are used only to link to the owner's own profiles, in one colour.
 */
import {
  siAcademia, siApplepodcasts, siArtstation, siAudiomack, siBehance, siBitbucket, siBlogger, siBluesky, siBuymeacoffee,
  siCaldotcom, siCalendly, siCodewars, siCrunchbase, siDevdotto, siDiscord, siDribbble, siFacebook, siFigma,
  siFiverr, siFlickr, siGhost, siGithub, siGitlab, siGoodreads, siGooglescholar, siGumroad, siHackerrank, siHashnode,
  siHuggingface, siInstagram, siKaggle, siKofi, siLeetcode, siLinktree, siMastodon, siMedium, siMessenger, siNpm,
  siOrcid, siPatreon, siPinterest, siProducthunt, siPypi, siQuora, siReddit, siReplit, siResearchgate, siRss, siSignal,
  siSnapchat, siSoundcloud, siSpotify, siStackoverflow, siSubstack, siTelegram, siThreads, siTiktok, siTumblr, siTwitch, siUnsplash,
  siUpwork, siVimeo, siVk, siWechat, siWhatsapp, siWordpress, siX, siYoutube,
} from "simple-icons";

/** Generic symbols (Lucide) for platforms without a brand mark, and for contact channels. */
export type GenericIcon = "globe" | "link" | "code" | "message" | "card" | "bag" | "music" | "pen" | "mail" | "phone" | "pin";

export type PlatformIcon = { path: string } | { generic: GenericIcon };
export type PlatformInfo = { name: string; icon: PlatformIcon };

/** A plain "in" monogram in a rounded square (letters cut out), 24 × 24. */
const LINKEDIN_MONOGRAM = "M2.5 0h19A2.5 2.5 0 0 1 24 2.5v19a2.5 2.5 0 0 1-2.5 2.5h-19A2.5 2.5 0 0 1 0 21.5v-19A2.5 2.5 0 0 1 2.5 0z" +
  "M4.85 6.6a1.75 1.75 0 1 0 3.5 0a1.75 1.75 0 1 0-3.5 0zM5.1 9.6h3v9.3h-3zM10.2 9.6h2.9v9.3h-2.9z" +
  "M13.1 11c.6-1 1.7-1.6 3-1.6 2.3 0 3.6 1.5 3.6 4.1v5.4h-3v-4.9c0-1.3-.5-2-1.6-2-1.1 0-2 .8-2 2.1z";

const si = (icon: { path: string }): PlatformIcon => ({ path: icon.path });

export const PLATFORMS: Record<string, PlatformInfo> = {
  facebook: { name: "Facebook", icon: si(siFacebook) },
  instagram: { name: "Instagram", icon: si(siInstagram) },
  x: { name: "X (Twitter)", icon: si(siX) },
  threads: { name: "Threads", icon: si(siThreads) },
  tiktok: { name: "TikTok", icon: si(siTiktok) },
  snapchat: { name: "Snapchat", icon: si(siSnapchat) },
  pinterest: { name: "Pinterest", icon: si(siPinterest) },
  bluesky: { name: "Bluesky", icon: si(siBluesky) },
  mastodon: { name: "Mastodon", icon: si(siMastodon) },
  reddit: { name: "Reddit", icon: si(siReddit) },
  tumblr: { name: "Tumblr", icon: si(siTumblr) },
  vk: { name: "VK", icon: si(siVk) },
  wechat: { name: "WeChat", icon: si(siWechat) },
  linkedin: { name: "LinkedIn", icon: { path: LINKEDIN_MONOGRAM } },
  upwork: { name: "Upwork", icon: si(siUpwork) },
  fiverr: { name: "Fiverr", icon: si(siFiverr) },
  crunchbase: { name: "Crunchbase", icon: si(siCrunchbase) },
  producthunt: { name: "Product Hunt", icon: si(siProducthunt) },
  github: { name: "GitHub", icon: si(siGithub) },
  gitlab: { name: "GitLab", icon: si(siGitlab) },
  bitbucket: { name: "Bitbucket", icon: si(siBitbucket) },
  stackoverflow: { name: "Stack Overflow", icon: si(siStackoverflow) },
  devto: { name: "DEV Community", icon: si(siDevdotto) },
  hashnode: { name: "Hashnode", icon: si(siHashnode) },
  codepen: { name: "CodePen", icon: { generic: "code" } },
  kaggle: { name: "Kaggle", icon: si(siKaggle) },
  leetcode: { name: "LeetCode", icon: si(siLeetcode) },
  hackerrank: { name: "HackerRank", icon: si(siHackerrank) },
  codewars: { name: "Codewars", icon: si(siCodewars) },
  huggingface: { name: "Hugging Face", icon: si(siHuggingface) },
  npm: { name: "npm", icon: si(siNpm) },
  pypi: { name: "PyPI", icon: si(siPypi) },
  replit: { name: "Replit", icon: si(siReplit) },
  behance: { name: "Behance", icon: si(siBehance) },
  dribbble: { name: "Dribbble", icon: si(siDribbble) },
  figma: { name: "Figma Community", icon: si(siFigma) },
  artstation: { name: "ArtStation", icon: si(siArtstation) },
  unsplash: { name: "Unsplash", icon: si(siUnsplash) },
  flickr: { name: "Flickr", icon: si(siFlickr) },
  medium: { name: "Medium", icon: si(siMedium) },
  substack: { name: "Substack", icon: si(siSubstack) },
  wordpress: { name: "WordPress", icon: si(siWordpress) },
  ghost: { name: "Ghost", icon: si(siGhost) },
  blogger: { name: "Blogger", icon: si(siBlogger) },
  quora: { name: "Quora", icon: si(siQuora) },
  goodreads: { name: "Goodreads", icon: si(siGoodreads) },
  youtube: { name: "YouTube", icon: si(siYoutube) },
  vimeo: { name: "Vimeo", icon: si(siVimeo) },
  twitch: { name: "Twitch", icon: si(siTwitch) },
  spotify: { name: "Spotify", icon: si(siSpotify) },
  applepodcasts: { name: "Apple Podcasts", icon: si(siApplepodcasts) },
  soundcloud: { name: "SoundCloud", icon: si(siSoundcloud) },
  audiomack: { name: "Audiomack", icon: si(siAudiomack) },
  boomplay: { name: "Boomplay", icon: { generic: "music" } },
  whatsapp_channel: { name: "WhatsApp Channel", icon: si(siWhatsapp) },
  telegram: { name: "Telegram", icon: si(siTelegram) },
  discord: { name: "Discord", icon: si(siDiscord) },
  slack: { name: "Slack", icon: { generic: "message" } },
  signal: { name: "Signal", icon: si(siSignal) },
  messenger: { name: "Messenger", icon: si(siMessenger) },
  googlescholar: { name: "Google Scholar", icon: si(siGooglescholar) },
  orcid: { name: "ORCID", icon: si(siOrcid) },
  researchgate: { name: "ResearchGate", icon: si(siResearchgate) },
  academia: { name: "Academia.edu", icon: si(siAcademia) },
  patreon: { name: "Patreon", icon: si(siPatreon) },
  buymeacoffee: { name: "Buy Me a Coffee", icon: si(siBuymeacoffee) },
  kofi: { name: "Ko-fi", icon: si(siKofi) },
  gumroad: { name: "Gumroad", icon: si(siGumroad) },
  selar: { name: "Selar", icon: { generic: "bag" } },
  paystack: { name: "Paystack page", icon: { generic: "card" } },
  calendly: { name: "Calendly", icon: si(siCalendly) },
  caldotcom: { name: "Cal.com", icon: si(siCaldotcom) },
  linktree: { name: "Linktree", icon: si(siLinktree) },
  website: { name: "Website", icon: { generic: "globe" } },
  blog: { name: "Blog", icon: { generic: "pen" } },
  rss: { name: "RSS feed", icon: si(siRss) },
  other: { name: "Other link", icon: { generic: "link" } },
};

/** Contact channels from Site settings, drawn with the same icon component as social links. */
export const CHANNEL_ICONS: Record<"email" | "whatsapp" | "phone" | "location", PlatformIcon> = {
  email: { generic: "mail" },
  whatsapp: si(siWhatsapp),
  phone: { generic: "phone" },
  location: { generic: "pin" },
};

export function platformInfo(key: string): PlatformInfo {
  return Object.hasOwn(PLATFORMS, key) ? PLATFORMS[key] : PLATFORMS.other;
}
