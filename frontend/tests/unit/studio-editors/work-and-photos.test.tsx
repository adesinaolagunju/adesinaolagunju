import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WorkEditor } from "@/components/admin/work/work-editor";
import { PhotosTab } from "@/components/admin/gallery/photos-tab";
import { studioRequest, StudioError } from "@/lib/studio-client";

vi.mock("@/lib/studio-client", () => {
  class StudioErrorStub extends Error {
    constructor(public status: number, message: string, public fields?: Record<string, string[]>) { super(message); }
  }
  return { studioRequest: vi.fn(), StudioError: StudioErrorStub,
    describeFieldErrors: (fields: Record<string, string[]>) => Object.entries(fields).map(([name, messages]) => `${name}: ${messages.join(" ")}`).join(" · ") };
});
vi.mock("@/components/admin/studio-shell", () => ({ useStudioToast: () => () => {} }));
const navigation = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: navigation.push }) }));
vi.mock("@/components/admin/media-library", () => ({ MediaLibrary: () => null, safeImageUrl: () => null }));

const request = vi.mocked(studioRequest);

function baseAnswers(path: string, method?: string) {
  if (path === "/api/studio/profiles") return { results: [{ id: 1 }] };
  if (path.startsWith("/api/studio/career-skill-groups") && method === "POST") return { id: 7, name: "Data", slug: "data", revision: 1 };
  if (path.startsWith("/api/studio/career-skill-groups")) return { results: [{ id: 3, name: "Web", slug: "web", revision: 1 }] };
  if (path.startsWith("/api/studio/career-skills")) return { results: [] };
  if (path.startsWith("/api/media")) return { results: [], has_more: false };
  if (path.startsWith("/api/studio/gallery-entries") && !method) return { results: [] };
  if (path.startsWith("/api/studio/gallery-albums") && !method) return { results: [] };
  return undefined;
}

async function fillRequired(title: string) {
  await userEvent.type(await screen.findByLabelText(/^Title/), title);
  await userEvent.click(screen.getByRole("checkbox", { name: "Web" }));
  await userEvent.type(screen.getByLabelText(/^Your role/), "Engineer");
}

describe("WorkEditor", () => {
  beforeEach(() => { request.mockReset(); });

  it("keeps MoreOptions collapsed and generates the slug from the title", async () => {
    request.mockImplementation(async (path: string) => baseAnswers(path) as never);
    render(<WorkEditor />);
    const summary = await screen.findByText("More options");
    expect(summary.closest("details")).not.toHaveAttribute("open");
    await userEvent.type(screen.getByLabelText(/^Title/), "Ledger Reconciler");
    expect(screen.getByLabelText(/Address \(slug\)/)).toHaveValue("ledger-reconciler");
  });

  it("highlights the required Title, Categories and Role before sending anything", async () => {
    request.mockImplementation(async (path: string, method?: string) => baseAnswers(path, method) as never);
    render(<WorkEditor />);
    await screen.findByLabelText(/^Title/);
    await userEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("Please correct the highlighted fields.")).toBeInTheDocument();
    for (const label of [/^Title/, /^Your role/]) expect(screen.getByLabelText(label)).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("checkbox", { name: "Web" })).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Tick at least one category, or create a new one.")).toBeInTheDocument();
    expect(request).not.toHaveBeenCalledWith("/api/studio/portfolio-projects", "POST", expect.anything());
  });

  it("creates a new category (a skill group) from the page and selects it", async () => {
    request.mockImplementation(async (path: string, method?: string) => baseAnswers(path, method) as never);
    render(<WorkEditor />);
    await userEvent.type(await screen.findByLabelText(/^Title/), "Pipeline");
    await userEvent.click(screen.getByRole("checkbox", { name: "Web" }));
    await userEvent.click(screen.getByRole("button", { name: "+ New category" }));
    await userEvent.type(screen.getByLabelText(/^New category name/), "Data{Enter}");
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-skill-groups", "POST", expect.objectContaining({ name: "Data", profile: 1 })));
    // Several categories: the new one is ticked next to Web.
    expect(await screen.findByRole("checkbox", { name: "Data" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Web" })).toBeChecked();
    await userEvent.type(screen.getByLabelText(/^Your role/), "Engineer");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/portfolio-projects", "POST", expect.objectContaining({ categories: [3, 7] })));
  }, 15_000); // types a lot; slow when the whole suite runs in parallel

  it("returns to the Work list after publishing, stays after a draft, and updates the saved draft instead of creating it again", async () => {
    navigation.push.mockReset();
    request.mockImplementation(async (path: string, method?: string, body?: unknown) => {
      if (method === "POST" && path === "/api/studio/portfolio-projects") return { id: 9, revision: 1, title: "Ledger", ...(body as object) } as never;
      if (method === "PATCH" && path === "/api/studio/portfolio-projects/9") return { title: "Ledger", ...(body as object), id: 9, revision: 2 } as never;
      return baseAnswers(path, method) as never;
    });
    render(<WorkEditor />);
    await fillRequired("Ledger");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/portfolio-projects", "POST", expect.objectContaining({ status: "draft" })));
    expect(navigation.push).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/admin/work"));
    // The draft saved first is updated, not created a second time.
    expect(request).toHaveBeenCalledWith("/api/studio/portfolio-projects/9", "PATCH", expect.objectContaining({ status: "published", expected_revision: 1 }));
    expect(request.mock.calls.filter(([path, method]) => path === "/api/studio/portfolio-projects" && method === "POST")).toHaveLength(1);
  });

  it("shows a server field error next to its field", async () => {
    request.mockImplementation(async (path: string, method?: string) => {
      if (method === "POST" && path === "/api/studio/portfolio-projects") throw new StudioError(400, "invalid", { role: ["This field may not be blank."] });
      return baseAnswers(path, method) as never;
    });
    render(<WorkEditor />);
    await fillRequired("Ledger");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(screen.getByText("This field may not be blank.")).toBeInTheDocument());
    expect(screen.getByLabelText(/^Your role/)).toHaveAttribute("aria-invalid", "true");
  });

  it("explains in words a problem that has no field on screen (a taken address)", async () => {
    request.mockImplementation(async (path: string, method?: string) => {
      if (method === "POST" && path === "/api/studio/portfolio-projects") throw new StudioError(400, "invalid", { non_field_errors: ["This value is already in use."] });
      return baseAnswers(path, method) as never;
    });
    render(<WorkEditor />);
    await fillRequired("Ledger");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText(/Another case study already uses this address/)).toBeInTheDocument();
  });

  it("opens the conflict dialog on HTTP 409", async () => {
    request.mockImplementation(async (path: string, method?: string) => {
      if (method === "POST" && path === "/api/studio/portfolio-projects") throw new StudioError(409, "conflict");
      return baseAnswers(path, method) as never;
    });
    render(<WorkEditor />);
    await fillRequired("Conflicting");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("This item was changed in another tab or device.")).toBeInTheDocument();
  });

  it("R9: new sections are shown on the page, can be switched off, and Ctrl+S saves a published case study in place", async () => {
    navigation.push.mockReset();
    request.mockImplementation(async (path: string, method?: string, body?: unknown) => {
      if (method === "POST" && path === "/api/studio/portfolio-projects") return { id: 9, revision: 1, title: "Ledger", ...(body as object) } as never;
      if (method === "PATCH" && path === "/api/studio/portfolio-projects/9") return { title: "Ledger", ...(body as object), id: 9, revision: 2 } as never;
      return baseAnswers(path, method) as never;
    });
    render(<WorkEditor />);
    await fillRequired("Ledger");
    await userEvent.click(screen.getByRole("button", { name: "Add section" }));
    const shown = screen.getByRole("switch", { name: /^Show Problem on the page/ });
    expect(shown).toBeChecked();
    await userEvent.type(screen.getByLabelText(/^Problem text/), "It was slow.");
    await userEvent.click(shown);
    expect(screen.getByRole("complementary", { name: "Details and preview" })).toHaveTextContent("1 of 1 sections is a draft");
    await userEvent.click(screen.getByRole("button", { name: "Show all sections on the page" }));
    expect(screen.getByRole("switch", { name: /^Show Problem on the page/ })).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/admin/work"));
    navigation.push.mockReset();
    await userEvent.keyboard("{Control>}s{/Control}");
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/portfolio-projects/9", "PATCH", expect.objectContaining({ status: "published", expected_revision: 1,
      sections: [expect.objectContaining({ title: "Problem", status: "published" })] })));
    expect(navigation.push).not.toHaveBeenCalled();
  }, 30_000);   // R12: took 5.03 s once while a production build ran alongside the suite (1.4 s on its own)
});

describe("gallery review (PhotosTab)", () => {
  beforeEach(() => {
    request.mockReset();
    // jsdom has no object URLs; the review cards only need a placeholder.
    URL.createObjectURL = vi.fn(() => "blob:fixture");
    URL.revokeObjectURL = vi.fn();
  });

  it("asks for alt text per photo and shows the error next to the alt field", async () => {
    request.mockImplementation(async (path: string, method?: string) => baseAnswers(path, method) as never);
    render(<PhotosTab />);
    await screen.findByText("Drop photos here");
    const input = document.querySelector<HTMLInputElement>('input[type="file"][multiple]');
    expect(input).not.toBeNull();
    fireEvent.change(input!, { target: { files: [new File(["x"], "IMG_0001.png", { type: "image/png" }), new File(["y"], "IMG_0002.png", { type: "image/png" })] } });
    expect(screen.getAllByRole("article")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Save all as drafts" }));
    expect(await screen.findByText("2 photos are missing alt text.")).toBeInTheDocument();
    const alt = screen.getAllByLabelText(/Alt text/)[0];
    expect(alt).toHaveAttribute("aria-invalid", "true");
    expect(screen.getAllByText("Alt text is required. Describe what is in the photo.")).toHaveLength(2);
  });

  it("fills alt text from a meaningful file name", async () => {
    request.mockImplementation(async (path: string, method?: string) => baseAnswers(path, method) as never);
    render(<PhotosTab />);
    await screen.findByText("Drop photos here");
    const input = document.querySelector<HTMLInputElement>('input[type="file"][multiple]');
    fireEvent.change(input!, { target: { files: [new File(["x"], "lagos-tech-summit-2024.jpg", { type: "image/jpeg" })] } });
    expect(screen.getByLabelText(/Alt text/)).toHaveValue("Lagos tech summit 2024");
  });

  it("explains alt text and shows the soft people notice without a checkbox", async () => {
    request.mockImplementation(async (path: string, method?: string) => baseAnswers(path, method) as never);
    render(<PhotosTab />);
    await screen.findByText("Drop photos here");
    expect(screen.getByRole("note")).toHaveTextContent("If other people are clearly visible");
    expect(screen.queryByRole("checkbox", { name: /people|consent/i })).toBeNull();
  });
});

export { StudioError };
