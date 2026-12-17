import { Code2, CreditCard, Globe, Link2, Mail, MapPin, MessageSquare, Music, PenLine, Phone, ShoppingBag } from "lucide-react";
import type { PublicSocialLink } from "@/lib/public-site";
import { CHANNEL_ICONS, platformInfo, type GenericIcon, type PlatformIcon } from "@/lib/social-platforms";

const GENERIC = { globe: Globe, link: Link2, code: Code2, message: MessageSquare, card: CreditCard, bag: ShoppingBag,
  music: Music, pen: PenLine, mail: Mail, phone: Phone, pin: MapPin } satisfies Record<GenericIcon, unknown>;

/** One icon, in the current text colour. Decorative: the link or button around it carries the name. */
export function BrandIcon({ icon, size = 20 }: { icon: PlatformIcon; size?: number }) {
  if ("generic" in icon) {
    const Generic = GENERIC[icon.generic];
    return <Generic aria-hidden="true" focusable="false" size={size} strokeWidth={1.75} />;
  }
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={size} height={size} fill="currentColor"
    fillRule="evenodd"><path d={icon.path} /></svg>;
}

export type Channel = { key: string; label: string; href: string; icon: PlatformIcon; external: boolean; detail?: string };

/** Email and WhatsApp (when public) followed by the social links for one placement, in the owner's order. */
export function channelsFor(placement: "footer" | "contact" | "hero" | "header",
  links: PublicSocialLink[], contact?: { email: string; whatsapp: string }): Channel[] {
  const channels: Channel[] = [];
  if (contact?.email && (placement === "footer" || placement === "contact")) {
    channels.push({ key: "email", label: "Email", href: `mailto:${contact.email}`, icon: CHANNEL_ICONS.email,
      external: false, detail: contact.email });
  }
  if (contact?.whatsapp && (placement === "footer" || placement === "contact")) {
    channels.push({ key: "whatsapp", label: "WhatsApp", href: `https://wa.me/${contact.whatsapp}`,
      icon: CHANNEL_ICONS.whatsapp, external: true, detail: `+${contact.whatsapp}` });
  }
  for (const link of links) {
    // Data cached before phase R2 has no placements: it showed in the footer and on the contact page.
    const placements = Array.isArray(link.placements) ? link.placements : ["footer", "contact"];
    if (!placements.includes(placement)) continue;
    const platformKey = typeof link.platform === "string" ? link.platform : "website";
    const info = platformInfo(platformKey);
    channels.push({ key: `${platformKey}-${link.url}`, label: link.label || info.name, href: link.url,
      icon: info.icon, external: true, detail: displayAddress(link.url) });
  }
  return channels;
}

function displayAddress(url: string): string {
  try {
    const parsed = new URL(url);
    // Keep the query when it identifies the profile (for example facebook.com/profile.php?id=…).
    return `${parsed.hostname.replace(/^www\./, "")}${parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/$/, "")}${parsed.search}`;
  } catch { return url; }
}

/** A row of round icon buttons (footer, hero). Each has an accessible name and a tooltip. */
export function SocialIconRow({ channels, label, className = "" }: { channels: Channel[]; label: string; className?: string }) {
  if (!channels.length) return null;
  return <ul aria-label={label} className={`social-icon-row ${className}`}>
    {channels.map((channel) => <li key={channel.key}>
      <a className="social-icon-button" href={channel.href} title={channel.label}
        {...(channel.external ? { target: "_blank", rel: "noopener noreferrer me" } : {})}>
        <BrandIcon icon={channel.icon} />
        <span className="sr-only">{channel.label}{channel.external ? " (opens in a new tab)" : ""}</span>
      </a>
    </li>)}
  </ul>;
}

/** Larger cards with the icon, the name and the address (contact page). */
export function ChannelCards({ channels }: { channels: Channel[] }) {
  if (!channels.length) return null;
  return <ul className="channel-cards" aria-label="Ways to connect">
    {channels.map((channel) => <li key={channel.key}>
      <a className={`channel-card${channel.key === "whatsapp" ? " is-whatsapp" : ""}`} href={channel.href}
        {...(channel.external ? { target: "_blank", rel: "noopener noreferrer me" } : {})}>
        <span className="channel-card-icon"><BrandIcon icon={channel.icon} size={22} /></span>
        <span className="channel-card-text">
          <span className="channel-card-name">{channel.label}</span>
          {channel.detail && <span className="channel-card-detail">{channel.detail}</span>}
        </span>
        {channel.external && <span className="sr-only"> (opens in a new tab)</span>}
      </a>
    </li>)}
  </ul>;
}
