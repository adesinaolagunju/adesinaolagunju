"use client";

import Link from "next/link";
import { Check, Moon, RotateCcw, Sun, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { BusyButton, Toggle, useBusyAction } from "@/components/admin/ui/index";
import { SingleProfile } from "@/components/admin/single-profile";
import { useStudioToast } from "@/components/admin/studio-shell";
import { BrandIcon } from "@/components/public/social-icons";
import { CHANNEL_ICONS, PLATFORMS } from "@/lib/social-platforms";
import { studioRequest, StudioError } from "@/lib/studio-client";
import { FONT_NAMES, FONT_VARIABLES, TOKEN_KEYS, type FontKey, type ThemeTokens } from "@/lib/theme-tokens";

type BaseKey = "primary" | "accent" | "highlight" | "background" | "surface" | "text";
type DarkKey = "background" | "surface" | "text" | "accent";
type Values = Record<BaseKey, string> & {
  preset: string; heading_font: FontKey; body_font: FontKey; reading_font: FontKey;
  dark_overrides: Partial<Record<DarkKey, string>>; allow_dark_mode: boolean;
};
type ReportRow = { pair: string; label: string; ratio: number; minimum: number; ok: boolean };
type Report = { light: ReportRow[]; dark: ReportRow[] };
type Preset = { key: string; name: string; description: string; values: Omit<Values, "dark_overrides" | "allow_dark_mode"> };
type Version = { id: number; revision: number; created_at: string; values: Values };
type StudioTheme = {
  profile: number; revision: number; values: Values; tokens: { light: ThemeTokens; dark: ThemeTokens }; report: Report;
  adjusted: { light_link: boolean }; presets: Preset[]; versions: Version[];
};
type Preview = { tokens: { light: ThemeTokens; dark: ThemeTokens }; report: Report; adjusted: { light_link: boolean }; errors: string[] };

const COLOUR_FIELDS: { key: BaseKey; label: string; hint: string }[] = [
  { key: "primary", label: "Primary", hint: "Hero and footer background, headings." },
  { key: "accent", label: "Accent", hint: "Buttons, links and the active menu item." },
  { key: "highlight", label: "Highlight", hint: "Small details: rules, badges, the gold button. Not used for body text." },
  { key: "background", label: "Background", hint: "The page background." },
  { key: "surface", label: "Cards", hint: "Cards, form fields and panels." },
  { key: "text", label: "Text", hint: "Body text. Secondary text, lines and borders are derived from it." },
];
const DARK_FIELDS: { key: DarkKey; label: string }[] = [
  { key: "background", label: "Background" }, { key: "surface", label: "Cards" }, { key: "text", label: "Text" }, { key: "accent", label: "Accent" },
];
const HEX = /^#[0-9a-fA-F]{6}$/;
// A colour input needs a literal value while the text beside it holds an unfinished one.
const PICKER_FALLBACK = "#000000"; // colour-lint-allow: form value, not a colour in use
const FORMAT_HINT = "Use the form #RRGGBB, for example #14213D."; // colour-lint-allow: example text, not a colour in use
const BASE_KEYS = COLOUR_FIELDS.map((field) => field.key);

function sameBase(a: Pick<Values, BaseKey>, b: Pick<Values, BaseKey>) {
  return BASE_KEYS.every((key) => a[key].toUpperCase() === b[key].toUpperCase());
}

/** CSS custom properties for the preview frame (the same names the public site uses). */
function tokenStyle(tokens: ThemeTokens, values: Values): CSSProperties {
  const style: Record<string, string> = {};
  for (const key of TOKEN_KEYS) style[`--color-${key.replaceAll("_", "-")}`] = tokens[key];
  style["--font-heading-face"] = `var(${FONT_VARIABLES[values.heading_font]})`;
  style["--font-body-face"] = `var(${FONT_VARIABLES[values.body_font]})`;
  style["--font-reading-face"] = `var(${FONT_VARIABLES[values.reading_font]})`;
  return style as CSSProperties;
}

export function AppearancePage() {
  return <SingleProfile>{(id) => <AppearanceEditor profileId={Number(id)} />}</SingleProfile>;
}

function AppearanceEditor({ profileId }: { profileId: number }) {
  const toast = useStudioToast();
  const actions = useBusyAction();
  const [theme, setTheme] = useState<StudioTheme | null>(null);
  const [values, setValues] = useState<Values | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mode, setMode] = useState<"light" | "dark">("light");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const requestId = useRef(0);

  const load = useCallback(async () => {
    try {
      const data = await studioRequest<StudioTheme>(`/api/studio/theme?profile=${profileId}`);
      setTheme(data); setValues(data.values);
      setPreview({ tokens: data.tokens, report: data.report, adjusted: data.adjusted, errors: [] });
      setError(""); setFieldErrors({});
    } catch { setError("Unable to load the theme. Check your connection and retry."); }
  }, [profileId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  // Recompute the tokens and the readability check on the server whenever a value changes (debounced).
  useEffect(() => {
    if (!values || !theme) return;
    if (!BASE_KEYS.every((key) => HEX.test(values[key]))) return;
    const id = ++requestId.current;
    const timer = window.setTimeout(() => {
      studioRequest<Preview>("/api/studio/theme-preview", "POST", values)
        .then((data) => { if (id === requestId.current) setPreview(data); })
        .catch(() => { /* the last good preview stays */ });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [values, theme]);

  const dirty = useMemo(() => Boolean(theme && values && JSON.stringify(theme.values) !== JSON.stringify(values)), [theme, values]);
  if (error && !theme) return <p role="alert" className="ds-card">{error}</p>;
  if (!theme || !values || !preview) return <p role="status" className="ds-muted">Loading the theme…</p>;

  function change(next: Partial<Values>) {
    setValues((current) => {
      if (!current || !theme) return current;
      const merged = { ...current, ...next };
      // Colours that match a preset keep its name; anything else is "custom".
      if (BASE_KEYS.some((key) => key in next)) {
        const match = theme.presets.find((preset) => sameBase(preset.values, merged));
        merged.preset = match ? match.key : "custom";
      }
      return merged;
    });
  }

  function applyPreset(preset: Preset) {
    setValues((current) => current && { ...current, ...preset.values, preset: preset.key, dark_overrides: {} });
  }

  async function save() {
    if (!values || !theme) return;
    await actions.run("save", async () => {
      try {
        const data = await studioRequest<StudioTheme>("/api/studio/theme", "POST", { profile: profileId, expected_revision: theme.revision, ...values });
        setTheme(data); setValues(data.values); setFieldErrors({}); setError("");
        toast("Theme published. Your site now uses these colours and fonts.");
      } catch (reason) {
        if (reason instanceof StudioError && reason.status === 409) {
          setError("The theme was changed in another window. Reload to see the latest version, then apply your changes again.");
        } else if (reason instanceof StudioError && reason.fields) {
          setFieldErrors(reason.fields);
          setError("The theme was not published. Fix the problems listed below.");
        } else setError("The theme could not be published. Check your connection and retry.");
      }
    });
  }

  const presetName = theme.presets.find((preset) => preset.key === values.preset)?.name ?? "Custom";
  const failing = [...preview.report.light, ...preview.report.dark].filter((row) => !row.ok).length;
  const tokens = mode === "dark" && values.allow_dark_mode ? preview.tokens.dark : preview.tokens.light;

  return <div className="grid gap-8">
    <header className="studio-appearance-header">
      <div>
        <h1 className="text-3xl font-semibold">Appearance</h1>
        <p className="ds-muted">Brand colours and fonts for your public site. Nothing changes on the site until you publish.</p>
        <p className="mt-1 text-sm"><Link className="ds-link" href="/admin/design-system">See every component in your published theme</Link></p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {dirty && <span className="studio-badge is-warning">Unpublished changes</span>}
        <button type="button" className="ds-button ds-button-secondary" disabled={!dirty || actions.busy}
          onClick={() => { setValues(theme.values); setFieldErrors({}); setError(""); }}>Discard</button>
        <BusyButton className="ds-button ds-button-primary" busy={actions.pending === "save"} busyText="Publishing…"
          disabled={!dirty || failing > 0} onClick={() => void save()}>Publish theme</BusyButton>
      </div>
    </header>
    {error && <p role="alert" className="ds-card text-danger">{error}</p>}
    {fieldErrors.contrast && <ul role="alert" className="ds-card grid gap-1 text-sm text-danger">{fieldErrors.contrast.map((item) => <li key={item}>{item}</li>)}</ul>}

    <div className="studio-appearance-layout">
      <div className="grid gap-8">
        <section aria-labelledby="presets-heading" className="grid gap-3">
          <h2 id="presets-heading" className="text-xl font-semibold">Presets</h2>
          <div className="studio-preset-grid">
            {theme.presets.map((preset) => {
              const active = values.preset === preset.key;
              return <button key={preset.key} type="button" aria-pressed={active} onClick={() => applyPreset(preset)}
                className={active ? "studio-preset is-active" : "studio-preset"}>
                <span className="studio-preset-swatches" aria-hidden="true">
                  {(["primary", "accent", "highlight", "background"] as BaseKey[]).map((key) =>
                    <span key={key} style={{ background: preset.values[key] }} />)}
                </span>
                <span className="studio-preset-name">{preset.name}{active && <Check aria-hidden="true" size={16} />}</span>
                <span className="ds-muted text-sm">{preset.description}</span>
              </button>;
            })}
          </div>
          <p className="ds-muted text-sm">Current: <strong>{presetName}</strong>{values.preset === "custom" && " (your own colours)"}.</p>
        </section>

        <section aria-labelledby="colours-heading" className="grid gap-4">
          <h2 id="colours-heading" className="text-xl font-semibold">Colours</h2>
          <div className="studio-colour-grid">
            {COLOUR_FIELDS.map((field) => <ColourField key={field.key} id={`colour-${field.key}`} label={field.label} hint={field.hint}
              value={values[field.key]} error={fieldErrors[field.key]?.[0]} onChange={(value) => change({ [field.key]: value } as Partial<Values>)} />)}
          </div>
          {preview.adjusted.light_link && <p className="studio-note"><TriangleAlert aria-hidden="true" size={18} />
            Your accent is too light for link text on the background, so links use a darker shade of it ({preview.tokens.light.link}). Buttons keep your accent.</p>}
        </section>

        <section aria-labelledby="fonts-heading" className="grid gap-4">
          <h2 id="fonts-heading" className="text-xl font-semibold">Fonts</h2>
          <div className="studio-colour-grid">
            {([["heading_font", "Headings"], ["body_font", "Body text"], ["reading_font", "Article titles and quotes"]] as const).map(([key, label]) =>
              <label key={key} className="grid gap-2">
                <span className="ds-label">{label}</span>
                <select className="ds-input" value={values[key]} onChange={(event) => change({ [key]: event.target.value as FontKey })}>
                  {(Object.keys(FONT_NAMES) as FontKey[]).map((font) => <option key={font} value={font}>{FONT_NAMES[font]}</option>)}
                </select>
                <span className="studio-font-sample" style={{ fontFamily: `var(${FONT_VARIABLES[values[key]]})` }}>The quick brown fox</span>
              </label>)}
          </div>
        </section>

        <section aria-labelledby="dark-heading" className="grid gap-4">
          <h2 id="dark-heading" className="text-xl font-semibold">Dark mode</h2>
          <Toggle id="allow-dark" label="Let visitors switch to dark mode" hint="Adds a sun/moon button to the header. Light is always the default; a visitor's choice is remembered in their browser."
            checked={values.allow_dark_mode} onChange={(allow) => change({ allow_dark_mode: allow })} />
          {values.allow_dark_mode && <details className="studio-details">
            <summary>Adjust dark colours (optional)</summary>
            <p className="ds-muted text-sm">Dark colours are worked out from your palette. Set one here only to override it.</p>
            <div className="studio-colour-grid">
              {DARK_FIELDS.map((field) => {
                const override = values.dark_overrides[field.key];
                return <div key={field.key} className="grid gap-2">
                  <ColourField id={`dark-${field.key}`} label={`Dark ${field.label.toLowerCase()}`} value={override ?? preview.tokens.dark[field.key === "background" ? "bg" : field.key === "accent" ? "link" : field.key]}
                    hint={override ? "Your override." : "Automatic."}
                    onChange={(value) => change({ dark_overrides: { ...values.dark_overrides, [field.key]: value } })} />
                  {override && <button type="button" className="ds-link justify-self-start text-sm"
                    onClick={() => { const next = { ...values.dark_overrides }; delete next[field.key]; change({ dark_overrides: next }); }}>Use automatic</button>}
                </div>;
              })}
            </div>
          </details>}
        </section>

        <section aria-labelledby="check-heading" className="grid gap-3">
          <h2 id="check-heading" className="text-xl font-semibold">Readability check</h2>
          <p className="ds-muted text-sm">Every pair must pass in light and dark mode before the theme can be published (WCAG AA).</p>
          {preview.errors.length > 0 && <ul role="alert" className="grid gap-1 text-sm text-danger">{preview.errors.map((item) => <li key={item}>{item}</li>)}</ul>}
          <div className="studio-report">
            {(values.allow_dark_mode ? (["light", "dark"] as const) : (["light"] as const)).map((reportMode) => <table key={reportMode} className="studio-report-table">
              <caption>{reportMode === "light" ? "Light mode" : "Dark mode"}</caption>
              <thead><tr><th scope="col">Pair</th><th scope="col">Contrast</th><th scope="col">Result</th></tr></thead>
              <tbody>{preview.report[reportMode].map((row) => <tr key={row.pair}>
                <th scope="row">{row.label}</th><td>{row.ratio.toFixed(2)}:1 <span className="ds-muted">(min {row.minimum})</span></td>
                <td>{row.ok ? <span className="studio-badge is-ok">Pass</span> : <span className="studio-badge is-error">Fails</span>}</td>
              </tr>)}</tbody>
            </table>)}
          </div>
        </section>

        {theme.versions.length > 0 && <section aria-labelledby="history-heading" className="grid gap-3">
          <h2 id="history-heading" className="text-xl font-semibold">History</h2>
          <ul className="grid gap-2">{theme.versions.map((version, index) => <li key={version.id} className="ds-card flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-3">
              <span className="studio-preset-swatches is-small" aria-hidden="true">{(["primary", "accent", "highlight", "background"] as BaseKey[]).map((key) =>
                <span key={key} style={{ background: version.values[key] }} />)}</span>
              <span>{theme.presets.find((preset) => preset.key === version.values.preset)?.name ?? "Custom"} · published {new Date(version.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}{index === 0 && " (current)"}</span>
            </span>
            {index > 0 && <button type="button" className="ds-button ds-button-secondary inline-flex items-center gap-2"
              onClick={() => setValues({ ...version.values })}><RotateCcw aria-hidden="true" size={16} />Load this version</button>}
          </li>)}</ul>
          <p className="ds-muted text-sm">Loading a version only changes this form. Publish it to put it back on the site.</p>
        </section>}
      </div>

      <aside className="studio-appearance-preview" aria-label="Live preview">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Live preview</h2>
          {values.allow_dark_mode && <div role="group" aria-label="Preview mode" className="flex gap-1">
            <button type="button" className={mode === "light" ? "studio-icon-button is-on" : "studio-icon-button"} aria-pressed={mode === "light"}
              onClick={() => setMode("light")} title="Light"><Sun aria-hidden="true" size={18} /><span className="sr-only">Light</span></button>
            <button type="button" className={mode === "dark" ? "studio-icon-button is-on" : "studio-icon-button"} aria-pressed={mode === "dark"}
              onClick={() => setMode("dark")} title="Dark"><Moon aria-hidden="true" size={18} /><span className="sr-only">Dark</span></button>
          </div>}
        </div>
        <ThemePreview tokens={tokens} values={values} />
      </aside>
    </div>
  </div>;
}

function ColourField({ id, label, hint, value, error, onChange }: { id: string; label: string; hint?: string; value: string; error?: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(value);
  const [shown, setShown] = useState(value);
  if (shown !== value) { setShown(value); setText(value); }
  const valid = HEX.test(text);
  return <div className="grid gap-2">
    <label htmlFor={`${id}-hex`} className="ds-label">{label}</label>
    <div className="studio-colour-input">
      <input type="color" aria-label={`${label} colour picker`} value={HEX.test(value) ? value.toLowerCase() : PICKER_FALLBACK}
        onChange={(event) => { setText(event.target.value.toUpperCase()); onChange(event.target.value.toUpperCase()); }} />
      <input id={`${id}-hex`} className="ds-input" value={text} maxLength={7} spellCheck={false} aria-invalid={!valid || Boolean(error) || undefined}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => { const next = event.target.value.trim(); setText(next); if (HEX.test(next)) onChange(next.toUpperCase()); }} />
    </div>
    {hint && <p id={`${id}-hint`} className="ds-muted text-xs">{hint}</p>}
    {(!valid || error) && <p className="text-xs text-danger">{error ?? FORMAT_HINT}</p>}
  </div>;
}

/** A small page drawn with the candidate tokens: header, hero, card, button, form field and footer icons. */
function ThemePreview({ tokens, values }: { tokens: ThemeTokens; values: Values }) {
  const icons = [PLATFORMS.linkedin.icon, PLATFORMS.github.icon, PLATFORMS.x.icon, CHANNEL_ICONS.whatsapp, CHANNEL_ICONS.email];
  return <div className="theme-preview" style={tokenStyle(tokens, values)}>
    <div className="theme-preview-header"><span className="theme-preview-wordmark">Your Name</span><span className="theme-preview-nav"><span>About</span><span className="is-active">Work</span><span>Insights</span></span></div>
    <div className="theme-preview-hero">
      <p className="theme-preview-title">Building useful things</p>
      <p className="theme-preview-statement">One strong line about your work.</p>
      <div className="flex flex-wrap gap-2"><span className="theme-preview-gold">Explore my work</span><span className="theme-preview-outline">Get in touch</span></div>
    </div>
    <div className="theme-preview-body">
      <div className="theme-preview-card">
        <p className="theme-preview-h3">A case study</p>
        <p>Body text reads comfortably on cards and on the page.</p>
        <p className="theme-preview-muted">Secondary text, dates and captions.</p>
        <span className="theme-preview-link">Read the case study</span>
      </div>
      <div className="theme-preview-field"><span className="theme-preview-muted">Email</span><span className="theme-preview-input">you@example.com</span></div>
      <span className="theme-preview-button">Send message</span>
      <p className="theme-preview-article">An article title in the reading font</p>
    </div>
    <div className="theme-preview-footer">
      <span className="theme-preview-wordmark is-on-primary">Your Name</span>
      <span className="flex gap-2">{icons.map((icon, index) => <span key={index} className="theme-preview-icon"><BrandIcon icon={icon} size={16} /></span>)}</span>
    </div>
  </div>;
}
