import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cacheLife = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ cacheLife, cacheTag: vi.fn() }));
const studio = vi.hoisted(() => ({ request: vi.fn(), toast: vi.fn() }));
vi.mock("@/lib/studio-client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/studio-client")>()), studioRequest: studio.request }));
vi.mock("@/components/admin/studio-shell", () => ({ useStudioToast: () => studio.toast }));

import { profileOverride, siteProfile } from "@/lib/site-profile";
import { contentSummary, overrideNotice, receiverText, type SiteProfileRow, type SiteState } from "@/lib/site-admin";
import { SitePanel } from "@/components/admin/site-panel";

const counts = { jobs: 0, credentials: 0, case_studies: 0, articles: 0, photos: 0, profile_sections: 0 };
const row = (id: number, slug: string, extra: Partial<SiteProfileRow> = {}): SiteProfileRow => ({
  id, slug, display_name: slug === "main" ? "Main Owner" : `Profile ${slug}`, status: "published", revision: 3, is_primary: false, live: true,
  updated_at: "2026-12-19T10:00:00Z", counts, total: 0, ...extra });

describe("which profile the public site shows", () => {
  beforeEach(() => {
    cacheLife.mockClear();
    process.env.BACKEND_URL = "http://backend.test";
    process.env.PUBLIC_BACKEND_URL = "http://backend.test";
  });
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.SITE_PROFILE_SLUG; });

  it("uses SITE_PROFILE_SLUG when it is set, without asking the backend", async () => {
    process.env.SITE_PROFILE_SLUG = "owner";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await siteProfile()).toEqual({ ok: true, data: "owner" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(profileOverride({ SITE_PROFILE_SLUG: "  " })).toBeNull();
    expect(profileOverride({ SITE_PROFILE_SLUG: "bad slug!" })).toBeNull();
  });

  it("otherwise asks for the primary profile, and says not found when there is none", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ slug: "main" })));
    expect(await siteProfile()).toEqual({ ok: true, data: "main" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    expect(await siteProfile()).toMatchObject({ ok: false, notFound: true });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ slug: "../etc" })));
    await expect(siteProfile()).rejects.toThrow();   // an unexpected answer is treated as a failure, never used in a URL
  });
});

describe("Settings › Site wording", () => {
  it("summarises a profile's content", () => {
    expect(contentSummary(row(1, "a", { counts: { ...counts, jobs: 2, articles: 1 } }))).toBe("2 jobs · 1 article");
    expect(contentSummary(row(1, "a"))).toBe("No content");
  });

  it("explains SITE_PROFILE_SLUG: the same profile, another one, or a missing one", () => {
    const profiles = [row(1, "main", { is_primary: true }), row(2, "old")];
    expect(overrideNotice({ override: null, profiles })).toBeNull();
    expect(overrideNotice({ override: "main", profiles })).toMatchObject({ tone: "note", target: null });
    expect(overrideNotice({ override: "old", profiles })).toMatchObject({ tone: "warn", target: { slug: "old" } });
    expect(overrideNotice({ override: "gone", profiles })?.text).toMatch(/does not exist/);
  });

  it("says where messages go", () => {
    const base = { notification_email: "", environment_receiver: "o•••@example.com", sending_configured: true, sender: "site@example.com", has_settings: true };
    expect(receiverText({ ...base, receiver_source: "studio", notification_email: "me@example.org" })).toBe("New messages are emailed to me@example.org.");
    expect(receiverText({ ...base, receiver_source: "environment" })).toMatch(/o•••@example.com \(from your hosting settings\)/);
    expect(receiverText({ ...base, receiver_source: "none", environment_receiver: "" })).toMatch(/only kept in your Inbox/);
  });
});

describe("SitePanel", () => {
  let state: SiteState;
  beforeEach(() => {
    studio.request.mockReset(); studio.toast.mockReset();
    state = {
      profiles: [row(1, "main", { is_primary: true, counts: { ...counts, jobs: 4 }, total: 4 }), row(2, "debug-1", { counts: { ...counts, articles: 2 }, total: 2 }),
        row(3, "draft-one", { status: "draft", live: false })],
      delivery: { notification_email: "", environment_receiver: "o•••@example.com", receiver_source: "environment", sending_configured: false, sender: "", has_settings: true },
      override: null, site_url: "https://owner.example.org",
    };
    studio.request.mockImplementation(async (path: string, method?: string, body?: Record<string, unknown>) => {
      if (path === "/api/studio/site" && !method) return state;
      if (path === "/api/studio/site/profiles/2/primary") return { profiles: [{ ...state.profiles[1], is_primary: true }, { ...state.profiles[0], is_primary: false }, state.profiles[2]] };
      if (path === "/api/studio/site/profiles/2" && method === "DELETE") return { items_removed: 2, profiles: [state.profiles[0], state.profiles[2]] };
      if (path === "/api/studio/site" && method === "PATCH") return { delivery: { ...state.delivery, notification_email: body?.notification_email, receiver_source: "studio" } };
      throw new Error(path);
    });
  });

  it("shows the address, the profiles and the email state", async () => {
    render(<SitePanel />);
    expect(await screen.findByRole("link", { name: "owner.example.org" })).toHaveAttribute("href", "https://owner.example.org");
    const items = screen.getAllByRole("listitem").filter((item) => item.classList.contains("site-profile"));
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("Main Owner/mainPrimary"), expect.stringContaining("Profile debug-1"), expect.stringContaining("Profile draft-one")]);
    expect(within(items[0]).queryByRole("button")).toBeNull();   // the primary profile has no actions
    expect(within(items[2]).getByText("Publish it to make it primary")).toBeInTheDocument();
    expect(screen.getByText(/Email sending is not set up/)).toBeInTheDocument();
    expect(screen.getByText(/emailed to o•••@example.com/)).toBeInTheDocument();
  });

  it("makes a profile primary and deletes another only after its name is typed", async () => {
    const first = render(<SitePanel />);
    await userEvent.click(await screen.findByRole("button", { name: "Make primary Profile debug-1" }));
    expect(studio.request).toHaveBeenCalledWith("/api/studio/site/profiles/2/primary", "POST", { expected_revision: 3 });
    expect(studio.toast).toHaveBeenCalledWith("Profile debug-1 is now the primary profile. The Studio and your site use it.");

    first.unmount();
    render(<SitePanel />);
    await userEvent.click(await screen.findByRole("button", { name: "Delete Profile debug-1" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Profile debug-1?" });
    expect(dialog).toHaveTextContent("(2 articles)");
    const confirm = within(dialog).getByRole("button", { name: "Delete profile" });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText("Type “debug-1” to confirm"), "debug-1");
    await userEvent.click(confirm);
    expect(studio.request).toHaveBeenCalledWith("/api/studio/site/profiles/2", "DELETE", { expected_revision: 3, confirm_slug: "debug-1" });
    await waitFor(() => expect(studio.toast).toHaveBeenCalledWith("Profile debug-1 was deleted, with 2 items."));
  });

  it("warns when the hosting setting names another profile, and saves the message address", async () => {
    state.override = "debug-1";
    render(<SitePanel />);
    expect(await screen.findByRole("alert")).toHaveTextContent("so your site shows Profile debug-1, not the primary profile");
    await userEvent.type(screen.getByLabelText(/^Send new messages to/), "inbox@example.org");
    await userEvent.click(screen.getByRole("button", { name: "Save address" }));
    expect(studio.request).toHaveBeenCalledWith("/api/studio/site", "PATCH", { notification_email: "inbox@example.org" });
    expect(await screen.findByText("New messages are emailed to inbox@example.org.")).toBeInTheDocument();
  });
});
