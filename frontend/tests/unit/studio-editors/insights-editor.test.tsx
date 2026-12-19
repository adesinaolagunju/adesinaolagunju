import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InsightsEditor } from "@/components/admin/insights/insights-editor";
import { studioRequest, StudioError } from "@/lib/studio-client";

vi.mock("@/lib/studio-client", () => {
  class StudioErrorStub extends Error {
    constructor(public status: number, message: string, public fields?: Record<string, string[]>) { super(message); }
  }
  return { studioRequest: vi.fn(), StudioError: StudioErrorStub };
});
vi.mock("@/components/admin/studio-shell", () => ({ useStudioToast: () => () => {} }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("@/components/admin/media-library", () => ({ MediaLibrary: () => null, safeImageUrl: () => null }));
vi.mock("@/components/admin/rich-text-editor", () => ({
  RichTextEditor: ({ onChange }: { onChange: (doc: unknown) => void }) => (
    <textarea aria-label="Body" onChange={(event) => onChange({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: event.target.value }] }] })} />
  ),
}));

const request = vi.mocked(studioRequest);

function answer(overrides: Record<string, unknown> = {}) {
  request.mockImplementation(async (path: string) => {
    if (path === "/api/studio/profiles") return { results: [{ id: 1 }] } as never;
    if (path === "/api/studio/writing-categories") return { results: [{ id: 3, name: "Essays", status: "published" }] } as never;
    if (path === "/api/studio/writing-tags") return { results: [] } as never;
    if (path in overrides) return overrides[path] as never;
    throw new Error(`unexpected ${path}`);
  });
}

describe("InsightsEditor", () => {
  beforeEach(() => { request.mockReset(); answer(); });

  it("keeps the rarely used fields collapsed under More options", async () => {
    render(<InsightsEditor />);
    const summary = await screen.findByText("More options");
    expect(summary.closest("details")).not.toHaveAttribute("open");
  });

  it("generates the slug from the title until the slug is edited", async () => {
    render(<InsightsEditor />);
    await userEvent.type(await screen.findByLabelText(/^Title/), "Pan-African Unity");
    expect(screen.getByLabelText(/Address \(slug\)/)).toHaveValue("pan-african-unity");
  });

  it("shows a field error from the envelope next to its field", async () => {
    answer();
    request.mockImplementation(async (path: string, method?: string) => {
      if (path === "/api/studio/profiles") return { results: [{ id: 1 }] } as never;
      if (path === "/api/studio/writing-categories") return { results: [] } as never;
      if (path === "/api/studio/writing-tags") return { results: [] } as never;
      if (path === "/api/studio/writing-articles" && method === "POST") {
        throw new StudioError(400, "Please correct the highlighted fields.", { title: ["This field may not be blank."] });
      }
      throw new Error(`unexpected ${path}`);
    });
    render(<InsightsEditor />);
    await userEvent.type(await screen.findByLabelText(/^Title/), " ");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    const title = screen.getByLabelText(/^Title/);
    await waitFor(() => expect(screen.getByText("This field may not be blank.")).toBeInTheDocument());
    expect(title).toHaveAttribute("aria-invalid", "true");
    expect(title.getAttribute("aria-describedby")).toBe(`${title.id}-error`);
  });

  it("opens the conflict dialog on HTTP 409", async () => {
    request.mockImplementation(async (path: string, method?: string) => {
      if (path === "/api/studio/profiles") return { results: [{ id: 1 }] } as never;
      if (path === "/api/studio/writing-categories" || path === "/api/studio/writing-tags") return { results: [] } as never;
      if (path === "/api/studio/writing-articles" && method === "POST") throw new StudioError(409, "conflict");
      throw new Error(`unexpected ${path}`);
    });
    render(<InsightsEditor />);
    await userEvent.type(await screen.findByLabelText(/^Title/), "A title");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("This item was changed in another tab or device.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reload latest" })).toBeInTheDocument();
  });

  it("shows the meta description counter against the target", async () => {
    render(<InsightsEditor />);
    await screen.findByLabelText(/^Title/);
    expect(screen.getByText(/0\/160\./)).toBeInTheDocument();
  });

  it("R9: shows the checks in the side panel and saves with Ctrl+S without leaving the page", async () => {
    request.mockImplementation(async (path: string, method?: string) => {
      if (path === "/api/studio/profiles") return { results: [{ id: 1 }] } as never;
      if (path === "/api/studio/writing-categories" || path === "/api/studio/writing-tags") return { results: [] } as never;
      if (path === "/api/studio/writing-articles" && method === "POST") return { id: 9, title: "Hello", excerpt: "", slug: "hello", category: null, tags: [], attached_cover_asset_id: null,
        body: null, meta_title: "", meta_description: "", canonical_url: "", noindex: false, featured: false, private_note: "", publish_at: null, status: "draft", revision: 1 } as never;
      throw new Error(`unexpected ${path}`);
    });
    render(<InsightsEditor />);
    await userEvent.type(await screen.findByLabelText(/^Title/), "Hello");
    const panel = screen.getByRole("complementary", { name: "Details and preview" });
    expect(panel).toHaveTextContent("Add an excerpt.");
    expect(panel).toHaveTextContent("things to fix before publishing.");
    await userEvent.keyboard("{Control>}s{/Control}");
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/writing-articles", "POST", expect.objectContaining({ title: "Hello", status: "draft" })));
    expect(screen.getByLabelText(/^Title/)).toBeInTheDocument();
  });
});
