"use client";

import { ArrowRight, Bell, Heart, Image as ImageIcon, Inbox, Search, Share2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Badge, Chip } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardMedia, CardMeta, CardTitle } from "@/components/ui/card";
import { Carousel } from "@/components/ui/carousel";
import { CommandPalette } from "@/components/ui/command-palette";
import { DeviceFrame } from "@/components/ui/device-frame";
import { Dialog, DialogClose, DialogContent, DialogFooter, SheetContent } from "@/components/ui/dialog";
import { Callout, EmptyState, Skeleton } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select, Switch, TextArea } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { Section } from "@/components/ui/layout";
import { Lightbox } from "@/components/ui/lightbox";
import { ThemeRoot } from "@/components/ui/portal";
import { Tabs } from "@/components/ui/tabs";
import { FONT_VARIABLES, TOKEN_KEYS, type PublicTheme } from "@/lib/theme-tokens";

/** Inline variables for one mode, so the preview can show dark mode without switching the whole Studio. */
function modeStyle(theme: PublicTheme, mode: "light" | "dark"): CSSProperties {
  const style: Record<string, string> = {
    "--font-heading-face": `var(${FONT_VARIABLES[theme.fonts.heading]})`,
    "--font-body-face": `var(${FONT_VARIABLES[theme.fonts.body]})`,
    "--font-reading-face": `var(${FONT_VARIABLES[theme.fonts.reading]})`,
    colorScheme: mode,
  };
  for (const key of TOKEN_KEYS) style[`--color-${key.replaceAll("_", "-")}`] = theme[mode][key];
  if (mode === "dark") style["--color-code-bg"] = theme.dark.surface_muted;
  return style as CSSProperties;
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return <section className="ds-preview-group" aria-labelledby={`ds-${title.replaceAll(" ", "-").toLowerCase()}`}>
    <h2 id={`ds-${title.replaceAll(" ", "-").toLowerCase()}`} className="ds-preview-title">{title}</h2>
    {note && <p className="ds-preview-note">{note}</p>}
    <div className="ds-preview-body">{children}</div>
  </section>;
}

const PHOTOS = ["Morning", "Workshop", "Keynote"];

function Showcase() {
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [palette, setPalette] = useState(false);
  const [query, setQuery] = useState("");
  const [lightbox, setLightbox] = useState(false);
  const [photo, setPhoto] = useState(0);
  const [on, setOn] = useState(true);
  const [message, setMessage] = useState("A short note that is a little too long for the limit.");
  const [chips, setChips] = useState(["Django", "Next.js", "PostgreSQL"]);

  return <div className="ds-preview-stack">
    <Group title="Buttons" note="Solid for the main action, outline or ghost beside it, link inside text. Highlight and inverse sit on the hero colour.">
      <div className="ds-preview-row">
        <Button>Solid</Button><Button variant="outline">Outline</Button><Button variant="soft">Soft</Button>
        <Button variant="ghost">Ghost</Button><Button variant="link">Link</Button><Button variant="danger">Delete</Button>
      </div>
      <div className="ds-preview-row">
        <Button size="sm">Small</Button><Button size="lg" pill>Large pill</Button><Button loading loadingText="Saving…">Save</Button>
        <Button disabled>Disabled</Button><Button asChild variant="outline"><Link href="/admin/appearance">A link styled as a button <ArrowRight aria-hidden="true" size={16} /></Link></Button>
      </div>
      <div className="ds-preview-row ds-preview-on-primary">
        <Button variant="highlight">Highlight</Button><Button variant="inverse">Inverse</Button>
        <IconButton label="Share" icon={<Share2 size={18} />} variant="inverse" />
      </div>
    </Group>

    <Group title="Icon buttons" note="Every icon-only button has a required label: screen readers hear it and it shows as a tooltip.">
      <div className="ds-preview-row">
        <IconButton label="Search" icon={<Search size={18} />} /><IconButton label="Notifications" icon={<Bell size={18} />} variant="ghost" />
        <IconButton label="Like" icon={<Heart size={18} />} variant="solid" /><IconButton label="Inbox" icon={<Inbox size={18} />} square size="sm" />
      </div>
    </Group>

    <Group title="Badges and chips" note="The meaning is in the words; colour only supports it.">
      <div className="ds-preview-row">
        <Badge>Neutral</Badge><Badge tone="accent">Featured</Badge><Badge tone="success">Verified</Badge>
        <Badge tone="warning">Needs review</Badge><Badge tone="danger">Failed</Badge><Badge tone="accent" outline>Outline</Badge>
      </div>
      <div className="ds-preview-row">
        {chips.map((chip) => <Chip key={chip} onRemove={() => setChips((list) => list.filter((item) => item !== chip))}>{chip}</Chip>)}
        {!chips.length && <Button size="sm" variant="ghost" onClick={() => setChips(["Django", "Next.js", "PostgreSQL"])}>Bring the chips back</Button>}
      </div>
    </Group>

    <Group title="Cards" note="With a title link the whole card is clickable and lifts on hover.">
      <div className="ds-preview-grid">
        <Card as="article" interactive>
          <CardMedia ratio="16 / 10"><div className="ds-preview-art"><ImageIcon aria-hidden="true" size={28} /></div></CardMedia>
          <CardBody><Badge tone="accent">Case study</Badge><CardTitle href="/admin/work">A clickable card</CardTitle>
            <p>Cards hold one item: a project, an article, a service.</p><CardMeta>2026 · 6 min read</CardMeta></CardBody>
        </Card>
        <Card><CardTitle>Plain card</CardTitle><p>No link, no hover. Good for facts and short text.</p></Card>
        <Card variant="muted"><CardTitle>Muted card</CardTitle><p>For secondary blocks such as a sidebar note.</p></Card>
      </div>
    </Group>

    <Group title="Forms" note="Labels, hints, errors and counters are linked to the field for screen readers; required fields say so in words.">
      <div className="ds-preview-grid">
        <Field label="Name" hint="As you would like it shown." required><Input placeholder="Ada Reader" /></Field>
        <Field label="Email" error="Enter an email address, for example ada@example.com." required><Input type="email" defaultValue="ada@" /></Field>
        <Field label="Enquiry type"><Select defaultValue="project"><option value="project">A project</option><option value="talk">A talk</option></Select></Field>
        <Field label="Message" count={message.length} max={40}><TextArea value={message} onChange={(event) => setMessage(event.target.value)} /></Field>
        <div className="grid content-start gap-2"><Checkbox label="Send me a copy" defaultChecked /><Switch label="Show prices" checked={on} onCheckedChange={setOn} /></div>
      </div>
    </Group>

    <Group title="Dialogs, sheets and the command palette" note="Focus moves in and stays inside; Escape closes; focus returns to the button.">
      <div className="ds-preview-row">
        <Button variant="outline" onClick={() => setDialog(true)}>Open a dialog</Button>
        <Button variant="outline" onClick={() => setSheet(true)}>Open a side sheet</Button>
        <Button variant="outline" onClick={() => setPalette(true)}><Search aria-hidden="true" size={16} />Open the command palette</Button>
        <Button variant="outline" onClick={() => { setPhoto(0); setLightbox(true); }}><ImageIcon aria-hidden="true" size={16} />Open the lightbox</Button>
      </div>
      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent title="Remove this photo?" description="It leaves the gallery straight away. You can upload it again later.">
          <DialogFooter><DialogClose asChild><Button variant="outline">Keep it</Button></DialogClose>
            <DialogClose asChild><Button variant="danger">Remove</Button></DialogClose></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={sheet} onOpenChange={setSheet}>
        <SheetContent title="Filters">
          <div className="flex items-center justify-between"><p className="ui-dialog-title">Filters</p>
            <DialogClose asChild><Button variant="ghost" size="sm">Close</Button></DialogClose></div>
          <Field label="Year"><Select><option>All years</option><option>2026</option></Select></Field>
          <Checkbox label="Verified only" />
        </SheetContent>
      </Dialog>
      <CommandPalette open={palette} onOpenChange={setPalette} title="Command palette" inputLabel="Search commands" placeholder="Type a page name…"
        query={query} onQueryChange={setQuery} groups={[{ heading: "Studio", items: [
          { id: "appearance", label: "Appearance", href: "/admin/appearance", icon: <Sparkles size={18} /> },
          { id: "dashboard", label: "Dashboard", href: "/admin/dashboard", icon: <ArrowRight size={18} /> },
          { id: "gallery", label: "Gallery", href: "/admin/gallery", icon: <ImageIcon size={18} /> },
        ] }]} footer={<span><kbd className="ui-kbd">↑</kbd> <kbd className="ui-kbd">↓</kbd> <kbd className="ui-kbd">Enter</kbd></span>} />
      <Lightbox items={PHOTOS} index={photo} onIndexChange={setPhoto} open={lightbox} onOpenChange={setLightbox}
        renderMedia={(item) => <div className="ds-preview-art ds-preview-art-large" role="img" aria-label={`${item} (sample image)`}><ImageIcon aria-hidden="true" size={48} /></div>}
        renderDetails={(item) => <><h2>{item}</h2><p>A caption under the image, and a <a href="#ds-buttons">link</a>.</p></>} />
    </Group>

    <Group title="Tabs">
      <Tabs label="Example tabs" items={[
        { value: "overview", label: "Overview", content: <p>Arrow keys move between tabs.</p> },
        { value: "details", label: "Details", content: <p>Each panel is labelled by its tab.</p> },
        { value: "history", label: "History", content: <p>Use tabs for views of one thing, not for site navigation.</p> },
      ]} />
    </Group>

    <Group title="Messages and placeholders">
      <div className="grid gap-3">
        <Callout title="Good to know">Information that helps, shown in the link colour.</Callout>
        <Callout tone="success" title="Published">Your changes are live.</Callout>
        <Callout tone="warning" title="Check this">The cover image is smaller than the space it fills.</Callout>
        <Callout tone="danger" title="Not saved">The server did not answer. Try again.</Callout>
      </div>
      <div className="ds-preview-grid">
        <EmptyState icon={<Inbox size={22} />} title="No messages yet" action={<Button size="sm">Share your contact page</Button>}>
          <p>Messages from the contact form appear here.</p></EmptyState>
        <div className="grid content-start gap-3"><span className="sr-only">Example of content loading</span><Skeleton height="10rem" /><Skeleton width="70%" /><Skeleton width="40%" /></div>
      </div>
    </Group>

    <Group title="Device frames" note="For screenshots of work. The frame is decoration; the screenshot keeps its alt text.">
      <div className="ds-preview-devices">
        <DeviceFrame address="example.com/work" caption="Browser"><div className="ds-preview-art ds-preview-screen" role="img" aria-label="Sample screenshot" /></DeviceFrame>
        <DeviceFrame kind="tablet" caption="Tablet"><div className="ds-preview-art ds-preview-fill" role="img" aria-label="Sample screenshot" /></DeviceFrame>
        <DeviceFrame kind="phone" caption="Phone"><div className="ds-preview-art ds-preview-fill" role="img" aria-label="Sample screenshot" /></DeviceFrame>
      </div>
    </Group>

    <Group title="Carousel" note="Swipe, scroll or use the buttons; it never moves by itself.">
      <Carousel label="Sample testimonials" perView={{ md: 2, lg: 3 }}>
        {["Clear and calm to work with.", "Delivered ahead of time.", "Explained every decision.", "Would hire again.", "Thoughtful about users."].map((quote, index) =>
          <Card key={quote}><p>“{quote}”</p><CardMeta>Client {index + 1}</CardMeta></Card>)}
      </Carousel>
    </Group>

    <Group title="Reading text" note="The shared prose style (ui-prose) used by articles and simple pages.">
      <div className="ui-prose">
        <h2>A heading inside an article</h2>
        <p>Body text is set for comfortable reading, with <a href="#ds-reading-text">links underlined</a> and <code>inline code</code> on a quiet background.</p>
        <blockquote>Pull quotes use the reading font.</blockquote>
        <pre><code>const theme = await getPublicTheme();</code></pre>
      </div>
    </Group>
  </div>;
}

/**
 * Studio ▸ Appearance ▸ Components (phase R3): every shared component in the published theme, in light and dark,
 * for checking the look before using a component on the site. Nothing here is saved.
 */
export function DesignSystemPage({ theme }: { theme: PublicTheme }) {
  const [mode, setMode] = useState<"light" | "dark">("light");
  return <div className="grid gap-6">
    <header className="studio-appearance-header">
      <div>
        <p className="text-sm"><Link className="ds-link" href="/admin/appearance">Appearance</Link></p>
        <h1 className="text-3xl font-semibold">Components</h1>
        <p className="ds-muted">The building blocks of your site, in your published theme. Try them here; nothing is saved.</p>
      </div>
      <div role="radiogroup" aria-label="Colour mode" className="flex gap-2">
        {(["light", "dark"] as const).map((value) => <button key={value} type="button" role="radio" aria-checked={mode === value}
          className={`ds-button ${mode === value ? "ds-button-primary" : "ds-button-secondary"}`} onClick={() => setMode(value)}>
          {value === "light" ? "Light" : "Dark"}</button>)}
      </div>
    </header>
    {mode === "dark" && !theme.allow_dark_mode && <p className="studio-note">Dark mode is switched off for visitors (Appearance). This is how it would look.</p>}
    <ThemeRoot className="ds-preview" style={modeStyle(theme, mode)}>
      <Section title="Your site's components" intro="Section with a title and intro: the standard opening of a page block." eyebrow="Design system" headingLevel={2}>
        <Showcase />
      </Section>
    </ThemeRoot>
  </div>;
}
