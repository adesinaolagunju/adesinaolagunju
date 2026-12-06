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
  return { studioRequest: vi.fn(), StudioError: StudioErrorStub };
});
vi.mock("@/components/admin/studio-shell", () => ({ useStudioToast: () => () => {} }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("@/components/admin/media-library", () => ({ MediaLibrary: () => null, safeImageUrl: () => null }));

const request = vi.mocked(studioRequest);

function baseAnswers(path: string, method?: string) {
  if (path === "/api/studio/profiles") return { results: [{ id: 1 }] };
  if (path.startsWith("/api/studio/portfolio-technologies")) return { results: [] };
  if (path.startsWith("/api/media")) return { results: [], has_more: false };
  if (path.startsWith("/api/studio/gallery-entries") && !method) return { results: [] };
  if (path.startsWith("/api/studio/gallery-albums") && !method) return { results: [] };
  return undefined;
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

  it("shows a server field error next to its field", async () => {
    request.mockImplementation(async (path: string, method?: string) => {
      if (method === "POST" && path === "/api/studio/portfolio-projects") throw new StudioError(400, "invalid", { title: ["This field may not be blank."] });
      return baseAnswers(path, method) as never;
    });
    render(<WorkEditor />);
    await userEvent.type(await screen.findByLabelText(/^Title/), " ");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(screen.getByText("This field may not be blank.")).toBeInTheDocument());
    expect(screen.getByLabelText(/^Title/)).toHaveAttribute("aria-invalid", "true");
  });

  it("opens the conflict dialog on HTTP 409", async () => {
    request.mockImplementation(async (path: string, method?: string) => {
      if (method === "POST" && path === "/api/studio/portfolio-projects") throw new StudioError(409, "conflict");
      return baseAnswers(path, method) as never;
    });
    render(<WorkEditor />);
    await userEvent.type(await screen.findByLabelText(/^Title/), "Conflicting");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("This item was changed in another tab or device.")).toBeInTheDocument();
  });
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
    fireEvent.change(input!, { target: { files: [new File(["x"], "one.png", { type: "image/png" }), new File(["y"], "two.png", { type: "image/png" })] } });
    expect(screen.getAllByRole("article")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Save all as drafts" }));
    expect(await screen.findByText("2 photos are missing alt text.")).toBeInTheDocument();
    const alt = screen.getAllByLabelText(/Alt text/)[0];
    expect(alt).toHaveAttribute("aria-invalid", "true");
    expect(screen.getAllByText("Alt text is required. Describe what is in the photo.")).toHaveLength(2);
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
