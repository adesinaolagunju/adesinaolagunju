import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExperienceEditor } from "@/components/admin/experience/experience-editor";
import { studioRequest, StudioError } from "@/lib/studio-client";

vi.mock("@/lib/studio-client", () => {
  class StudioErrorStub extends Error {
    constructor(public status: number, message: string, public fields?: Record<string, string[]>) { super(message); }
  }
  return { studioRequest: vi.fn(), StudioError: StudioErrorStub };
});
vi.mock("@/components/admin/studio-shell", () => ({ useStudioToast: () => () => {} }));
vi.mock("@/components/admin/media/media-index", () => ({ loadMediaIndex: async () => new Map() }));
vi.mock("@/components/admin/media-library", () => ({ MediaLibrary: () => null, safeImageUrl: () => null }));
let currentTab = "jobs";
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/experience",
  useRouter: () => ({ replace: () => {}, push: () => {} }),
  useSearchParams: () => new URLSearchParams(currentTab === "jobs" ? "" : `tab=${currentTab}`),
}));

const request = vi.mocked(studioRequest);

function answer(path: string, method?: string, body?: unknown) {
  if (path.startsWith("/api/studio/career-organizations") && method === "POST") return { id: 99, name: (body as { name: string }).name, revision: 1 } as never;
  if (path.startsWith("/api/studio/career-organizations")) return { results: [{ id: 1, name: "Existing Co" }] } as never;
  if (path.startsWith("/api/studio/career-skill-groups")) return { results: [] } as never;
  if (path.startsWith("/api/studio/career-skills")) return { results: [] } as never;
  if (path.startsWith("/api/studio/career-experiences") && method === "POST") return { id: 5, revision: 1, role: "Engineer", status: "draft" } as never;
  if (path.startsWith("/api/studio/career-experiences")) return { results: [] } as never;
  if (path.startsWith("/api/studio/career-credentials")) return { results: [] } as never;
  return { results: [] } as never;
}

describe("ExperienceEditor", () => {
  beforeEach(() => { request.mockReset(); currentTab = "jobs"; });

  it("creates a new organisation inline when a job is saved with a name that is not in the list", async () => {
    request.mockImplementation(async (path: string, method?: string, body?: unknown) => answer(path, method, body));
    render(<ExperienceEditor id="1" />);
    await userEvent.click(await screen.findByRole("button", { name: "New entry" }));
    await userEvent.type(screen.getByLabelText(/^Organisation/), "Acme Ltd");
    expect(screen.getByText(/is new\. It will be created when you save\./)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Role/), "Engineer");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-organizations", "POST", expect.objectContaining({ name: "Acme Ltd", status: "published" })));
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-experiences", "POST", expect.objectContaining({ organization: 99, role: "Engineer" })));
  });

  it("links an existing organisation without creating a duplicate", async () => {
    request.mockImplementation(async (path: string, method?: string, body?: unknown) => answer(path, method, body));
    render(<ExperienceEditor id="1" />);
    await userEvent.click(await screen.findByRole("button", { name: "New entry" }));
    await userEvent.type(screen.getByLabelText(/^Organisation/), "existing co");
    await userEvent.click(await screen.findByRole("option", { name: "Existing Co" }));
    await userEvent.type(screen.getByLabelText(/^Role/), "Engineer");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-experiences", "POST", expect.objectContaining({ organization: 1 })));
    expect(request).not.toHaveBeenCalledWith("/api/studio/career-organizations", "POST", expect.anything());
  });

  it("explains that unverified links are hidden on the credentials tab", async () => {
    currentTab = "credentials";
    request.mockImplementation(async (path: string, method?: string, body?: unknown) => answer(path, method, body));
    render(<ExperienceEditor id="1" />);
    expect(await screen.findByText("Unverified links are hidden from the public site.")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: /^Verified/ })).not.toBeChecked();
  });

  it("shows a server field error next to its field", async () => {
    request.mockImplementation(async (path: string, method?: string, body?: unknown) => {
      if (path.startsWith("/api/studio/career-experiences") && method === "POST") {
        throw new StudioError(400, "invalid", { role: ["Enter a role."] });
      }
      return answer(path, method, body);
    });
    render(<ExperienceEditor id="1" />);
    await userEvent.click(await screen.findByRole("button", { name: "New entry" }));
    await userEvent.type(screen.getByLabelText(/^Role/), " ");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Enter a role.")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Role/)).toHaveAttribute("aria-invalid", "true");
  });
});
