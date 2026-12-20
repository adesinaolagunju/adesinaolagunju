"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CheckCircle2, AlertTriangle, XCircle, Plus, Trash2 } from "lucide-react";
import { Select, TextArea, TextField } from "@/components/admin/ui/fields";
import {
  completeBody, EMPTY_ANSWERS, firstErrorStep, isSetupOptions, stepErrors, STEPS,
  type SetupAnswers, type SetupOptions, type SetupState, type StepKey,
} from "@/lib/setup-wizard";

type Result = { status: number; data: Record<string, unknown> | null };

async function post(action: "check" | "complete", body: unknown): Promise<Result> {
  const csrf = await fetch("/api/admin/csrf", { cache: "no-store" });
  if (!csrf.ok) return { status: 503, data: null };
  const { token } = await csrf.json() as { token: string };
  const response = await fetch(`/api/setup/${action}`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": token }, body: JSON.stringify(body),
  });
  const data: unknown = await response.json().catch(() => null);
  return { status: response.status, data: data && typeof data === "object" ? data as Record<string, unknown> : null };
}

function message(result: Result, fallback: string) {
  return typeof result.data?.error === "string" ? result.data.error : fallback;
}

/** Sign the new owner in with the details they just chose (the same calls as the sign-in page). */
async function signIn(username: string, password: string): Promise<boolean> {
  try {
    const csrf = await fetch("/api/admin/csrf", { cache: "no-store" });
    if (!csrf.ok) return false;
    const { token } = await csrf.json() as { token: string };
    const response = await fetch("/api/admin/login", {
      method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
      body: JSON.stringify({ username, password }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function Closed({ state }: { state: Exclude<SetupState, "open"> | "error" }) {
  if (state === "closed") return <>
    <h1 className="text-2xl font-semibold">Setup is finished</h1>
    <p>This site already has an owner, so setup is closed for good.</p>
    <p><a className="ds-button ds-button-primary" href="/admin">Sign in</a></p>
  </>;
  if (state === "unconfigured") return <>
    <h1 className="text-2xl font-semibold">Set up your site</h1>
    <p>Setup is not switched on yet. To switch it on:</p>
    <ol className="list-decimal space-y-2 pl-6">
      <li>Create a random setup token of at least 32 characters, for example with
        {" "}<code>python -c &quot;import secrets; print(secrets.token_urlsafe(32))&quot;</code>.</li>
      <li>Add it to your backend&apos;s environment settings as <code>SETUP_TOKEN</code> and restart or redeploy the backend.</li>
      <li>Reload this page and paste the same token.</li>
    </ol>
    <p className="ds-muted text-sm">Already set up? <a href="/admin">Sign in</a>.</p>
  </>;
  return <>
    <h1 className="text-2xl font-semibold">Set up your site</h1>
    <p role="alert">The server did not answer. Check that the backend is running, then reload this page.</p>
  </>;
}

export function SetupWizard() {
  const [state, setState] = useState<SetupState | "loading" | "error">("loading");
  const [step, setStep] = useState(0);
  const [token, setToken] = useState("");
  const [options, setOptions] = useState<SetupOptions | null>(null);
  const [answers, setAnswers] = useState<SetupAnswers>(EMPTY_ANSWERS);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // The backend's messages stay until the owner edits that field, even while moving between steps.
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState<{ signedIn: boolean; live: boolean } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    let active = true;
    fetch("/api/setup/status", { cache: "no-store" })
      .then(async (response) => {
        const data: unknown = await response.json().catch(() => null);
        const value = data && typeof data === "object" && "state" in data ? data.state : null;
        if (active) setState(response.ok && (value === "open" || value === "closed" || value === "unconfigured") ? value : "error");
      })
      .catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, []);

  // Move focus to the new step's heading (not on first load), so screen readers hear where they are.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step, done]);

  const set = <K extends keyof SetupAnswers>(key: K, value: SetupAnswers[K]) => {
    setAnswers((current) => ({ ...current, [key]: value }));
    setServerErrors((current) => {
      if (!(key in current)) return current;
      const rest = { ...current };
      delete rest[key];
      return rest;
    });
  };
  const err = (field: string) => errors[field] ?? serverErrors[field];
  const go = (index: number) => { moved.current = true; setErrors({}); setFormError(""); setStep(index); };
  const current: StepKey = STEPS[step].key;

  async function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    if (current === "token") {
      setPending(true);
      try {
        const result = await post("check", { token: token.trim() });
        if (result.status === 200 && isSetupOptions(result.data)) {
          setOptions(result.data);
          go(1);
        } else if (result.data?.state === "closed") {
          setState("closed");
        } else {
          setErrors({ token: message(result, "That did not work. Try again.") });
        }
      } catch {
        setErrors({ token: "The server did not answer. Try again in a minute." });
      } finally {
        setPending(false);
      }
      return;
    }
    const found = stepErrors(current, answers);
    setErrors(found);
    if (Object.keys(found).length) return;
    if (current !== "publish") { go(step + 1); return; }
    setPending(true);
    try {
      const result = await post("complete", completeBody(token.trim(), answers));
      if (result.status === 201) {
        const signedIn = await signIn(answers.username.trim(), answers.password);
        moved.current = true;
        setDone({ signedIn, live: answers.go_live });
        return;
      }
      if (result.data?.state === "closed") { setState("closed"); return; }
      const fields = result.data?.fields && typeof result.data.fields === "object" ? result.data.fields as Record<string, string[]> : null;
      if (result.status === 400 && fields) {
        go(firstErrorStep(fields));
        setServerErrors(Object.fromEntries(Object.entries(fields).map(([key, list]) => [key, list.join(" ")])));
        if (fields.form) setFormError(fields.form.join(" "));
        return;
      }
      if (result.status === 403 && !result.data?.state) {
        go(0);
        setErrors({ token: message(result, "That setup token is not right.") });
        return;
      }
      setFormError(message(result, "Setup did not finish. Nothing was saved. Try again."));
    } catch {
      setFormError("The server did not answer. Nothing was saved. Try again in a minute.");
    } finally {
      setPending(false);
    }
  }

  let body: ReactNode;
  if (state === "loading") body = <p role="status">Checking whether setup is open…</p>;
  else if (state !== "open") body = <Closed state={state} />;
  else if (done) body = <>
    <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold">Your site is set up</h1>
    <p>{done.live ? "Your site is live. Visitors can see your profile now." : "Your site is private while you edit. Publish your profile when you are ready."}</p>
    {!done.signedIn && <p role="status">Sign in with the username and password you just chose.</p>}
    <h2 className="text-lg font-semibold">Next steps</h2>
    <ul className="list-disc space-y-1 pl-6">
      <li>Turn on two-factor sign-in in <a href="/admin/settings?tab=security">Settings › Security</a> (recommended).</li>
      <li>Add a portrait and your story in <a href="/admin/profile">Profile</a>.</li>
      <li>Import your experience from LinkedIn or a JSON Resume file in <a href="/admin/settings?tab=import">Settings › Import</a>.</li>
      <li>Remove <code>SETUP_TOKEN</code> from your backend settings. Setup is closed for good anyway.</li>
    </ul>
    <p className="flex flex-wrap gap-3">
      <a className="ds-button ds-button-primary" href={done.signedIn ? (answers.import_next ? "/admin/settings?tab=import" : "/admin/dashboard") : "/admin"}>
        {done.signedIn ? (answers.import_next ? "Go to Import" : "Open the Studio") : "Sign in"}
      </a>
      <a className="ds-button ds-button-secondary" href="/" target="_blank" rel="noreferrer">View site<span className="sr-only"> (opens in a new tab)</span></a>
    </p>
  </>;
  else body = <form onSubmit={next} noValidate className="grid gap-6">
    <div>
      <p className="ds-muted text-sm" id="setup-progress">Step {step + 1} of {STEPS.length}</p>
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold" aria-describedby="setup-progress">{STEPS[step].title}</h1>
      <div className="setup-progress" aria-hidden="true"><span style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} /></div>
    </div>

    {current === "token" && <>
      <p>Welcome. This creates your owner account and your site. Paste the setup token from your backend&apos;s environment settings (<code>SETUP_TOKEN</code>).</p>
      <TextField label="Setup token" type="password" autoComplete="off" spellCheck={false} required maxLength={256}
        value={token} onChange={(event) => setToken(event.target.value)} error={errors.token}
        hint="It is checked on the server and never stored in this browser." />
    </>}

    {current === "check" && options && <>
      <p>Secrets such as database and email keys stay in your hosting settings. This only checks that they are there.</p>
      <ul className="grid gap-3" aria-label="System check">
        {options.checks.map((check) => <li key={check.key} className="setup-check">
          {check.ok ? <CheckCircle2 aria-hidden="true" className="text-success" size={20} />
            : check.required ? <XCircle aria-hidden="true" className="text-danger" size={20} /> : <AlertTriangle aria-hidden="true" className="text-warning" size={20} />}
          <div><p className="font-medium">{check.label}: {check.ok ? "ready" : check.required ? "missing" : "not set up"}</p>
            <p className="ds-muted text-sm">{check.detail}</p></div>
        </li>)}
      </ul>
      {options.checks.some((check) => check.required && !check.ok) && <p role="alert">Fix the missing items in your hosting settings, then reload this page.</p>}
    </>}

    {current === "account" && <>
      <p>You sign in to the Studio with these. There is no public sign-up and no password reset by email, so keep them safe.</p>
      <TextField label="Username" required autoComplete="username" maxLength={150} value={answers.username}
        onChange={(event) => set("username", event.target.value)} error={err("username")} hint="Letters, numbers and @ . + - _ only." />
      <TextField label="Email" type="email" required autoComplete="email" maxLength={254} value={answers.email}
        onChange={(event) => set("email", event.target.value)} error={err("email")} />
      <TextField label="Password" type="password" required autoComplete="new-password" maxLength={1024} value={answers.password}
        onChange={(event) => set("password", event.target.value)} error={err("password")}
        hint="At least 8 characters. Not a common password, and not like your username." />
      <TextField label="Confirm password" type="password" required autoComplete="new-password" maxLength={1024} value={answers.confirm}
        onChange={(event) => set("confirm", event.target.value)} error={errors.confirm} />
    </>}

    {current === "about" && <>
      <TextField label="Your name" required maxLength={150} value={answers.display_name}
        onChange={(event) => set("display_name", event.target.value)} error={err("display_name")} hint="As it should appear on your site." />
      <TextField label="Headline" maxLength={250} value={answers.headline} onChange={(event) => set("headline", event.target.value)}
        error={err("headline")} hint="One line, for example “Software engineer and mentor”." />
      <TextArea label="Short bio" maxLength={2000} value={answers.bio} onChange={(event) => set("bio", event.target.value)}
        error={err("bio")} hint="Two or three sentences. You can write more later in Profile." />
      <TextField label="Location" maxLength={200} value={answers.location} onChange={(event) => set("location", event.target.value)}
        error={err("location")} hint="Optional. Shown on your site, for example “Lagos, Nigeria”." />
      <p className="ds-muted text-sm">You can add a portrait in Profile after setup.</p>
    </>}

    {current === "purpose" && options && <fieldset className="grid gap-3">
      <legend className="mb-2">Choose all that apply. This switches on the matching sections and arranges your home page. You can change it later.</legend>
      {options.purposes.map((purpose) => <label key={purpose.key} className="setup-choice">
        <input type="checkbox" checked={answers.purposes.includes(purpose.key)}
          onChange={(event) => set("purposes", event.target.checked ? [...answers.purposes, purpose.key] : answers.purposes.filter((key) => key !== purpose.key))} />
        <span>{purpose.name}</span>
      </label>)}
      {err("purposes") && <p role="alert" className="text-sm text-danger">{err("purposes")}</p>}
    </fieldset>}

    {current === "look" && options && <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="mb-2">Pick a starting look. Every option passes colour-contrast checks. You can fine-tune it in Appearance.</legend>
      {options.themes.map((theme) => <label key={theme.key} className="setup-choice setup-theme">
        <input type="radio" name="theme" value={theme.key} checked={answers.theme === theme.key} onChange={() => set("theme", theme.key)} />
        <span className="grid gap-2">
          <span className="font-medium">{theme.name}</span>
          <span className="setup-swatches" aria-hidden="true" style={{ background: theme.colours.background }}>
            {(["primary", "accent", "highlight", "text"] as const).map((name) => <span key={name} style={{ background: theme.colours[name] }} />)}
          </span>
          <span className="ds-muted text-sm">{theme.description}</span>
        </span>
      </label>)}
      {err("theme") && <p role="alert" className="text-sm text-danger">{err("theme")}</p>}
    </fieldset>}

    {current === "contact" && options && <>
      <TextField label="Contact email" type="email" maxLength={254} value={answers.contact_email}
        onChange={(event) => set("contact_email", event.target.value)} error={err("contact_email")}
        hint="Optional. Visitors can always message you through the contact form." />
      <label className="setup-choice"><input type="checkbox" checked={answers.show_contact_email}
        onChange={(event) => set("show_contact_email", event.target.checked)} /><span>Show this email on my site</span></label>
      <TextField label="WhatsApp number" inputMode="tel" maxLength={20} value={answers.whatsapp_number}
        onChange={(event) => set("whatsapp_number", event.target.value)} error={err("whatsapp_number")}
        hint="Optional, with the country code, for example +2348012345678. Shown as a WhatsApp button." />
      <fieldset className="grid gap-3">
        <legend className="ds-label mb-1">Social profiles</legend>
        {answers.social.map((row, index) => <div key={index} className="setup-social-row">
          <Select label={`Link ${index + 1} platform`} value={row.platform}
            onChange={(event) => set("social", answers.social.map((item, i) => i === index ? { ...item, platform: event.target.value } : item))}>
            {options.platforms.map((platform) => <option key={platform.key} value={platform.key}>{platform.name}</option>)}
          </Select>
          <TextField label={`Link ${index + 1} address`} type="url" inputMode="url" placeholder="https://" maxLength={500} value={row.url}
            onChange={(event) => set("social", answers.social.map((item, i) => i === index ? { ...item, url: event.target.value } : item))}
            error={errors[`social-${index}`]} />
          <button type="button" className="ds-button ds-button-secondary setup-remove" aria-label={`Remove link ${index + 1}`}
            onClick={() => set("social", answers.social.filter((_, i) => i !== index))}><Trash2 size={16} aria-hidden="true" /></button>
        </div>)}
        {err("social") && <p role="alert" className="text-sm text-danger">{err("social")}</p>}
        {answers.social.length < 8 && <button type="button" className="ds-button ds-button-secondary justify-self-start"
          onClick={() => set("social", [...answers.social, { platform: options.platforms.find((p) => p.key === "linkedin")?.key ?? options.platforms[0]?.key ?? "website", url: "" }])}>
          <Plus size={16} aria-hidden="true" /> Add a social profile</button>}
      </fieldset>
    </>}

    {current === "import" && <>
      <p>Already have your experience somewhere? After setup you can import it as drafts, then check and publish each item.</p>
      <ul className="list-disc space-y-1 pl-6">
        <li><strong>LinkedIn:</strong> the ZIP from LinkedIn&apos;s “Get a copy of your data”.</li>
        <li><strong>JSON Resume:</strong> a <code>resume.json</code> file.</li>
      </ul>
      <label className="setup-choice"><input type="checkbox" checked={answers.import_next}
        onChange={(event) => set("import_next", event.target.checked)} /><span>Take me to Import when setup is finished</span></label>
      <p className="ds-muted text-sm">Or skip this and add things yourself. Nothing is published without you.</p>
    </>}

    {current === "publish" && <>
      <dl className="setup-summary">
        <div><dt>Account</dt><dd>{answers.username} ({answers.email})</dd></div>
        <div><dt>Name</dt><dd>{answers.display_name}</dd></div>
        <div><dt>For</dt><dd>{options?.purposes.filter((p) => answers.purposes.includes(p.key)).map((p) => p.name).join(", ") || "Not chosen yet"}</dd></div>
        <div><dt>Look</dt><dd>{options?.themes.find((theme) => theme.key === answers.theme)?.name ?? answers.theme}</dd></div>
        <div><dt>Social profiles</dt><dd>{answers.social.length || "None yet"}</dd></div>
      </dl>
      <fieldset className="grid gap-3">
        <legend className="mb-2">When should visitors see your site?</legend>
        <label className="setup-choice"><input type="radio" name="go_live" checked={!answers.go_live} onChange={() => set("go_live", false)} />
          <span><span className="font-medium">Keep it private while I edit</span><span className="ds-muted block text-sm">Publish your profile from the Studio when you are ready.</span></span></label>
        <label className="setup-choice"><input type="radio" name="go_live" checked={answers.go_live} onChange={() => set("go_live", true)} />
          <span><span className="font-medium">Go live now</span><span className="ds-muted block text-sm">Your name, headline and bio are shown straight away.</span></span></label>
      </fieldset>
    </>}

    {formError && <p role="alert" className="text-danger">{formError}</p>}
    <div className="flex flex-wrap items-center gap-3">
      <button type="submit" className="ds-button ds-button-primary" disabled={pending || (current === "check" && Boolean(options?.checks.some((check) => check.required && !check.ok)))}
        aria-busy={pending || undefined}>
        {pending ? (current === "publish" ? "Setting up…" : "Checking…") : current === "publish" ? "Finish setup" : current === "token" ? "Check token" : "Continue"}
      </button>
      {step > 0 && <button type="button" className="ds-button ds-button-secondary" disabled={pending} onClick={() => go(step - 1)}>Back</button>}
    </div>
  </form>;

  return <main id="studio-content" tabIndex={-1} className="setup-page">
    <div className="ds-card setup-card">{body}</div>
  </main>;
}
