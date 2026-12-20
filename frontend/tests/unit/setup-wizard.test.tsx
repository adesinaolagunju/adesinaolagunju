import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SetupWizard } from "@/components/admin/setup/setup-wizard";
import { completeBody, EMPTY_ANSWERS, firstErrorStep, stepErrors, stepIndex, STEPS } from "@/lib/setup-wizard";
import { STUDIO_HELP, helpFor } from "@/lib/studio-help";
import { STUDIO_NAV_ITEMS } from "@/components/admin/studio-nav";
import { StudioHelpButton } from "@/components/admin/studio-help";

const OPTIONS = {
  checks: [
    { key: "database", label: "Database", ok: true, required: true, detail: "Connected." },
    { key: "email", label: "Email (Resend)", ok: false, required: false, detail: "Not set up: messages are still saved." },
  ],
  purposes: [{ key: "hired", name: "Get hired" }, { key: "clients", name: "Win clients" }],
  themes: [
    { key: "original", name: "Original", description: "Navy and green.", colours: { primary: "#14213D", accent: "#167D4B", highlight: "#E5B45A", background: "#FAFAF7", text: "#252A32" } },
    { key: "ocean", name: "Ocean", description: "Blue.", colours: { primary: "#0B3954", accent: "#087E8B", highlight: "#F2C14E", background: "#F7FAFC", text: "#1F2933" } },
  ],
  platforms: [{ key: "linkedin", name: "LinkedIn" }, { key: "github", name: "GitHub" }],
};

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response>;
function backend(state: string, handlers: Record<string, Handler> = {}) {
  const calls: { url: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (url === "/api/setup/status") return Response.json({ state });
    if (url === "/api/admin/csrf") return Response.json({ token: "t".repeat(64) });
    const handler = handlers[url];
    return handler ? handler(url, init) : new Response("{}", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("setup wizard rules", () => {
  it("routes each backend error to the step that shows the field", () => {
    expect(firstErrorStep({ password: ["Too common."] })).toBe(stepIndex("account"));
    expect(firstErrorStep({ social: ["Link 1: bad"], display_name: ["x"] })).toBe(stepIndex("about"));
    expect(firstErrorStep({ form: ["x"] })).toBe(stepIndex("publish"));
    expect(STEPS.map((step) => step.key)).toEqual(["token", "check", "account", "about", "purpose", "look", "contact", "import", "publish"]);
  });

  it("checks the obvious mistakes before sending, and never sends the confirmation", () => {
    expect(stepErrors("account", { ...EMPTY_ANSWERS, username: "a", email: "a@b.co", password: "longenough", confirm: "different" }))
      .toEqual({ confirm: "The two passwords are different." });
    expect(stepErrors("contact", { ...EMPTY_ANSWERS, social: [{ platform: "github", url: "github.com/x" }] }))
      .toEqual({ "social-0": "Start the address with https://." });
    const body = completeBody(" tok ", { ...EMPTY_ANSWERS, username: " ada ", confirm: "secret", import_next: true });
    expect(body).not.toHaveProperty("confirm");
    expect(body).not.toHaveProperty("import_next");
    expect(body).toMatchObject({ token: " tok ", username: "ada" });
  });
});

describe("<SetupWizard />", () => {
  it("explains how to switch setup on when SETUP_TOKEN is missing", async () => {
    backend("unconfigured");
    render(<SetupWizard />);
    expect(await screen.findByText(/Setup is not switched on yet/)).toBeInTheDocument();
    expect(screen.getAllByText("SETUP_TOKEN").length).toBeGreaterThan(0);
  });

  it("is closed for good once the site has an owner", async () => {
    backend("closed");
    render(<SetupWizard />);
    expect(await screen.findByRole("heading", { name: "Setup is finished" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/admin");
  });

  it("refuses a wrong token and shows the server's message", async () => {
    backend("open", { "/api/setup/check": () => Response.json({ error: "That setup token is not right." }, { status: 403 }) });
    const user = userEvent.setup();
    render(<SetupWizard />);
    await user.type(await screen.findByLabelText(/Setup token/), "wrong");
    await user.click(screen.getByRole("button", { name: "Check token" }));
    expect(await screen.findByText("That setup token is not right.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Setup token" })).toBeInTheDocument();
  });

  it("walks through every step, goes back to a refused password, then finishes and signs in", async () => {
    let attempts = 0;
    const calls = backend("open", {
      "/api/setup/check": () => Response.json(OPTIONS),
      "/api/setup/complete": () => (++attempts === 1
        ? Response.json({ error: "Please correct the highlighted fields.", fields: { password: ["This password is too common."] } }, { status: 400 })
        : Response.json({ username: "ada", profile: { slug: "ada", status: "published" } }, { status: 201 })),
      "/api/admin/login": () => Response.json({ ok: true }),
    });
    const user = userEvent.setup();
    render(<SetupWizard />);
    await user.type(await screen.findByLabelText(/Setup token/), "the-token");
    await user.click(screen.getByRole("button", { name: "Check token" }));

    const checks = await screen.findByRole("list", { name: "System check" });
    expect(within(checks).getByText("Email (Resend): not set up")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await user.type(screen.getByLabelText(/^Username/), "ada");
    await user.type(screen.getByLabelText(/^Email/), "ada@example.com");
    await user.type(screen.getByLabelText(/^Password/), "password");
    await user.type(screen.getByLabelText(/^Confirm password/), "password");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await user.click(screen.getByRole("button", { name: "Continue" }));   // the name is required
    expect(screen.getByText("Enter the name to show on your site.")).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Your name/), "Ada Example");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await user.click(screen.getByRole("checkbox", { name: "Win clients" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(screen.getByRole("radio", { name: /Ocean/ }));
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await user.click(screen.getByRole("button", { name: "Add a social profile" }));
    await user.type(screen.getByLabelText("Link 1 address"), "https://www.linkedin.com/in/ada");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));   // quick start

    expect(screen.getByRole("heading", { name: "Publish" })).toHaveFocus();
    await user.click(screen.getByRole("radio", { name: /Go live now/ }));
    await user.click(screen.getByRole("button", { name: "Finish setup" }));

    // The backend refused the password: back on the account step with its message.
    expect(await screen.findByText("This password is too common.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Your account" })).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/^Password/));
    await user.type(screen.getByLabelText(/^Password/), "a much better passphrase");
    await user.clear(screen.getByLabelText(/^Confirm password/));
    await user.type(screen.getByLabelText(/^Confirm password/), "a much better passphrase");
    for (let i = 0; i < 6; i++) await user.click(screen.getByRole("button", { name: "Continue" }));   // the answers are kept
    expect(screen.getByRole("radio", { name: /Go live now/ })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Finish setup" }));

    expect(await screen.findByRole("heading", { name: "Your site is set up" })).toBeInTheDocument();
    expect(screen.getByText(/Your site is live/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the Studio" })).toHaveAttribute("href", "/admin/dashboard");
    const sent = calls.filter((call) => call.url === "/api/setup/complete").at(-1)?.body;
    expect(sent).toMatchObject({ token: "the-token", username: "ada", password: "a much better passphrase", display_name: "Ada Example",
                                 purposes: ["clients"], theme: "ocean", go_live: true,
                                 social: [{ platform: "linkedin", url: "https://www.linkedin.com/in/ada" }] });
    expect(sent).not.toHaveProperty("confirm");
    expect(calls.find((call) => call.url === "/api/admin/login")?.body).toEqual({ username: "ada", password: "a much better passphrase" });
  }, 30_000);   // dozens of simulated keystrokes and clicks: over the 5 s default when the whole suite runs in parallel
});

describe("in-app help", () => {
  it("has help for every Studio screen", () => {
    for (const item of STUDIO_NAV_ITEMS) {
      expect(helpFor(item.href), item.href).not.toBeNull();
    }
    for (const help of Object.values(STUDIO_HELP)) {
      for (const place of help.appears) expect(place.href.startsWith("/")).toBe(true);
    }
  });

  it("opens from the ? button with where the screen appears on the site", async () => {
    const user = userEvent.setup();
    render(<StudioHelpButton href="/admin/work" label="Work" />);
    await user.click(screen.getByRole("button", { name: "Help: Work" }));
    const panel = await screen.findByRole("dialog", { name: "Help: Work" });
    expect(within(panel).getByRole("link", { name: /Work page/ })).toHaveAttribute("href", "/work");
    expect(within(panel).getByText(/Mark a case study as featured/)).toBeInTheDocument();
  });
});
