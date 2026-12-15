import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExperienceEditor } from "@/components/admin/experience/experience-editor";
import { studioRequest, StudioError } from "@/lib/studio-client";

vi.mock("@/lib/studio-client", () => {
  class StudioErrorStub extends Error {
    constructor(public status: number, message: string, public fields?: Record<string, string[]>) { super(message); }
  }
  return { studioRequest: vi.fn(), StudioError: StudioErrorStub, describeFieldErrors: (fields: Record<string, string[]>) => Object.entries(fields).map(([name, messages]) => `${name}: ${messages.join(" ")}`).join(" · ") };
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

  it("reuses an organisation that exists on the server but not yet in the list", async () => {
    let reads = 0;
    request.mockImplementation(async (path: string, method?: string, body?: unknown) => {
      if (path.startsWith("/api/studio/career-organizations") && method !== "POST") {
        reads += 1;
        return { results: reads === 1 ? [] : [{ id: 7, name: "Acme Ltd", slug: "acme-ltd" }] } as never;
      }
      return answer(path, method, body);
    });
    render(<ExperienceEditor id="1" />);
    await userEvent.click(await screen.findByRole("button", { name: "New entry" }));
    await userEvent.type(screen.getByLabelText(/^Organisation/), "Acme Ltd");
    await userEvent.type(screen.getByLabelText(/^Role/), "Founder");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-experiences", "POST", expect.objectContaining({ organization: 7 })));
    expect(request).not.toHaveBeenCalledWith("/api/studio/career-organizations", "POST", expect.anything());
  });

  it("adds a new skill from the credential popup and ticks it", async () => {
    currentTab = "credentials";
    request.mockImplementation(async (path: string, method?: string, body?: unknown) => {
      if (path.startsWith("/api/studio/career-skill-groups")) return { results: [{ id: 3, name: "Cloud", revision: 1 }] } as never;
      if (path.startsWith("/api/studio/career-skills") && method === "POST") return { id: 40, revision: 1, ...(body as object) } as never;
      if (path.startsWith("/api/studio/career-skills")) return { results: [] } as never;
      if (path.startsWith("/api/studio/career-credentials") && method === "POST") return { id: 9, revision: 1, title: "AWS", status: "draft" } as never;
      return answer(path, method, body);
    });
    render(<ExperienceEditor id="1" />);
    await userEvent.click(await screen.findByRole("button", { name: "New entry" }));
    await userEvent.type(screen.getByLabelText(/^Credential name/), "AWS");
    await userEvent.click(screen.getByRole("button", { name: "+ Add a new skill" }));
    await userEvent.type(screen.getByLabelText(/^Skill name/), "Terraform{Enter}");
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-skills", "POST", expect.objectContaining({ name: "Terraform", group: 3 })));
    expect(await screen.findByRole("checkbox", { name: "Terraform" })).toBeChecked();
    // Enter added the skill; it did not save the credential.
    expect(request).not.toHaveBeenCalledWith("/api/studio/career-credentials", "POST", expect.anything());
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-credentials", "POST", expect.objectContaining({ skills: [40] })));
  });

  describe("skills tab", () => {
    const groups = [{ id: 1, name: "Backend", revision: 3 }, { id: 2, name: "Empty group", revision: 1 }];
    const skills = [{ id: 10, name: "Django", group: 1, revision: 4 }];
    beforeEach(() => {
      currentTab = "skills";
      request.mockImplementation(async (path: string) => {
        if (path.startsWith("/api/studio/career-skill-groups")) return { results: groups } as never;
        if (path.startsWith("/api/studio/career-skills")) return { results: skills } as never;
        return { results: [] } as never;
      });
    });

    it("renames a skill and moves it to another group", async () => {
      render(<ExperienceEditor id="1" />);
      await userEvent.click(await screen.findByRole("button", { name: /Edit skill Django/ }));
      const name = await screen.findByLabelText(/^Name/);
      await userEvent.clear(name); await userEvent.type(name, "Django REST");
      await userEvent.selectOptions(screen.getByLabelText("Group"), "2");
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-skills/10", "PATCH", { name: "Django REST", group: 2, expected_revision: 4 }));
    });

    it("renames and deletes a group", async () => {
      render(<ExperienceEditor id="1" />);
      await userEvent.click(await screen.findByRole("button", { name: /Edit group Empty group/ }));
      const name = await screen.findByLabelText(/^Name/);
      await userEvent.clear(name); await userEvent.type(name, "Tools");
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-skill-groups/2", "PATCH", { name: "Tools", expected_revision: 1 }));
      await userEvent.click(await screen.findByRole("button", { name: /Delete group Empty group/ }));
      await userEvent.click(await screen.findByRole("button", { name: "Delete group" }));
      await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-skill-groups/2", "DELETE", { expected_revision: 1, permanent: true, confirm: true }));
    });

    it("explains that a group with skills cannot be deleted, without sending a request", async () => {
      render(<ExperienceEditor id="1" />);
      await userEvent.click(await screen.findByRole("button", { name: /Delete group Backend/ }));
      expect(await screen.findByText(/still has 1 skill/)).toBeInTheDocument();
      expect(request).not.toHaveBeenCalledWith("/api/studio/career-skill-groups/1", "DELETE", expect.anything());
    });

    it("deletes a skill after confirmation", async () => {
      render(<ExperienceEditor id="1" />);
      await userEvent.click(await screen.findByRole("button", { name: /Delete skill Django/ }));
      await userEvent.click(await screen.findByRole("button", { name: "Delete skill" }));
      await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-skills/10", "DELETE", { expected_revision: 4, permanent: true, confirm: true }));
    });
  });

  it("explains that unverified links are hidden on the credentials tab", async () => {
    currentTab = "credentials";
    request.mockImplementation(async (path: string, method?: string, body?: unknown) => answer(path, method, body));
    render(<ExperienceEditor id="1" />);
    // The editor opens in a dialog, so it is shown after "New entry".
    await userEvent.click(await screen.findByRole("button", { name: "New entry" }));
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
