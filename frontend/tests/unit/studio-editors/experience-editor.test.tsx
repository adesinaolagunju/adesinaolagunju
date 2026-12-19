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
const uploads = vi.hoisted(() => ({ uploadImage: vi.fn() }));
vi.mock("@/lib/image-upload", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/image-upload")>()), uploadImage: uploads.uploadImage }));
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
      await userEvent.click(await screen.findByRole("button", { name: "List" }));
      await userEvent.click(await screen.findByRole("button", { name: /Edit skill Django/ }));
      const name = await screen.findByLabelText(/^Name/);
      await userEvent.clear(name); await userEvent.type(name, "Django REST");
      await userEvent.selectOptions(screen.getByLabelText("Group"), "2");
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-skills/10", "PATCH", { name: "Django REST", group: 2, expected_revision: 4 }));
    });

    it("renames and deletes a group", async () => {
      render(<ExperienceEditor id="1" />);
      await userEvent.click(await screen.findByRole("button", { name: "List" }));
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
      await userEvent.click(await screen.findByRole("button", { name: "List" }));
      await userEvent.click(await screen.findByRole("button", { name: /Delete group Backend/ }));
      expect(await screen.findByText(/still has 1 skill/)).toBeInTheDocument();
      expect(request).not.toHaveBeenCalledWith("/api/studio/career-skill-groups/1", "DELETE", expect.anything());
    });

    it("deletes a skill after confirmation", async () => {
      render(<ExperienceEditor id="1" />);
      await userEvent.click(await screen.findByRole("button", { name: "List" }));
      await userEvent.click(await screen.findByRole("button", { name: /Delete skill Django/ }));
      await userEvent.click(await screen.findByRole("button", { name: "Delete skill" }));
      await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-skills/10", "DELETE", { expected_revision: 4, permanent: true, confirm: true }));
    });
  });

  describe("R9: skills board", () => {
    const groups = [{ id: 1, name: "Backend", revision: 3 }, { id: 2, name: "Frontend", revision: 1 }];
    const skills = [{ id: 10, name: "Django", group: 1, revision: 4, is_featured: false }];
    beforeEach(() => {
      currentTab = "skills";
      request.mockImplementation(async (path: string, method?: string, body?: unknown) => {
        if (path.startsWith("/api/studio/career-usage")) return { organizations: {}, skills: { 10: { projects: 4, experiences: 3, credentials: 0, services: 0 } } } as never;
        if (path.startsWith("/api/studio/career-skill-groups")) return { results: groups } as never;
        if (path === "/api/studio/career-skills/10" && method === "PATCH") return { ...skills[0], ...(body as object), revision: 5 } as never;
        if (path.startsWith("/api/studio/career-skills")) return { results: skills } as never;
        return { results: [] } as never;
      });
    });

    it("shows groups as columns with usage, moves a skill from its menu and stars it", async () => {
      render(<ExperienceEditor id="1" />);
      await userEvent.click(await screen.findByRole("button", { name: "Board" }));
      const backend = await screen.findByRole("list", { name: "Skills in Backend" });
      expect(backend).toHaveTextContent("Used in 4 projects, 3 roles");
      expect(screen.getByText("No skills yet. Drag one here or add one below.")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Featured: Django" }));
      await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-skills/10", "PATCH", { is_featured: true, expected_revision: 4 }));
      expect(await screen.findByRole("button", { name: "Featured: Django" })).toHaveAttribute("aria-pressed", "true");
      await userEvent.click(screen.getByRole("button", { name: "Actions for Django" }));
      await userEvent.click(await screen.findByRole("menuitem", { name: "Frontend" }));
      await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-skills/10", "PATCH", { group: 2, expected_revision: 5 }));
      expect(await screen.findByRole("list", { name: "Skills in Frontend" })).toHaveTextContent("Django");
    });
  });

  describe("R9: organisations tab", () => {
    const orgs = [
      { id: 1, name: "Acme Ltd", slug: "acme-ltd", website: "", description: "", status: "draft", publish_at: null, revision: 2 },
      { id: 2, name: "ACME Limited", slug: "acme-limited", website: "https://acme.example", description: "", status: "published", publish_at: "2020-01-01T00:00:00Z", revision: 1 },
      { id: 3, name: "Globex", slug: "globex", website: "", description: "", status: "draft", publish_at: null, revision: 1 },
    ];
    beforeEach(() => {
      currentTab = "organisations";
      request.mockImplementation(async (path: string, method?: string) => {
        if (path.startsWith("/api/studio/career-usage")) return { organizations: { 1: { experiences: 3, education: 0, credentials: 0 }, 2: { experiences: 1, education: 0, credentials: 1 } }, skills: {} } as never;
        if (path === "/api/studio/career/merge-organizations" && method === "POST") return { kept: { id: 1 }, moved: { experiences: 1, education: 0, credentials: 1 }, deleted: 1, published: true } as never;
        if (path.startsWith("/api/studio/career-organizations")) return { results: orgs } as never;
        return { results: [] } as never;
      });
    });

    it("finds duplicates, suggests the most used one to keep, and merges", async () => {
      render(<ExperienceEditor id="1" />);
      expect(await screen.findByRole("heading", { name: "1 possible duplicate" })).toBeInTheDocument();
      expect(screen.getByText(/^(Acme Ltd · ACME Limited|ACME Limited · Acme Ltd)$/)).toBeInTheDocument();
      expect(screen.getByText("3 jobs")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: /^Review and merge/ }));
      expect(screen.getByRole("radio", { name: /Acme Ltd/ })).toBeChecked();
      expect(screen.getByText("2 entries move to “Acme Ltd”. The other organisation is deleted. This cannot be undone.")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Merge into “Acme Ltd”" }));
      await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career/merge-organizations", "POST",
        { profile: 1, keep: { id: 1, revision: 2 }, merge: [{ id: 2, revision: 1 }] }));
      expect(await screen.findByText(/is now published/)).toBeInTheDocument();
    });

    it("refuses to delete an organisation in use, and merges a hand-picked selection", async () => {
      render(<ExperienceEditor id="1" />);
      await userEvent.click(await screen.findByRole("button", { name: "Delete Acme Ltd" }));
      expect(await screen.findByText(/is used by 3 jobs/)).toBeInTheDocument();
      expect(request).not.toHaveBeenCalledWith("/api/studio/career-organizations/1", "DELETE", expect.anything());
      expect(screen.getByRole("button", { name: /Merge selected/ })).toBeDisabled();
      await userEvent.click(screen.getByRole("checkbox", { name: "Select Globex" }));
      await userEvent.click(screen.getByRole("checkbox", { name: "Select ACME Limited" }));
      await userEvent.click(screen.getByRole("button", { name: "Merge selected (2)" }));
      // ACME Limited is used and published, so it is suggested.
      expect(screen.getByRole("radio", { name: /ACME Limited/ })).toBeChecked();
    });
  });

  it("R9: groups jobs under their organisation and adds another role there", async () => {
    currentTab = "jobs";
    request.mockImplementation(async (path: string) => {
      if (path.startsWith("/api/studio/career-organizations")) return { results: [{ id: 1, name: "Existing Co" }, { id: 2, name: "Older Co" }] } as never;
      if (path.startsWith("/api/studio/career-experiences")) return { results: [
        { id: 7, revision: 1, role: "Engineer", organization: 2, start_year: 2015, end_year: 2018, status: "published" },
        { id: 8, revision: 1, role: "Lead", organization: 1, start_year: 2020, is_current: true, status: "draft" },
        { id: 9, revision: 1, role: "Junior", organization: 1, start_year: 2018, end_year: 2020, status: "published" },
      ] } as never;
      return { results: [] } as never;
    });
    render(<ExperienceEditor id="1" />);
    const current = await screen.findByRole("region", { name: "Existing Co" });
    expect(current).toHaveTextContent("2 roles");
    expect(current.textContent!.indexOf("Lead")).toBeLessThan(current.textContent!.indexOf("Junior"));
    expect(current).toHaveTextContent("2020 – now");
    const regions = screen.getAllByRole("region").map((region) => region.getAttribute("aria-label"));
    expect(regions.indexOf("Existing Co")).toBeLessThan(regions.indexOf("Older Co"));
    await userEvent.click(screen.getByRole("button", { name: "+ Add another role here at Existing Co" }));
    expect(await screen.findByRole("textbox", { name: /^Organisation/ })).toHaveValue("Existing Co");
  });

  it("R9: creates several credentials at once from dropped certificate images", async () => {
    currentTab = "credentials";
    URL.createObjectURL = vi.fn(() => "blob:fixture");
    URL.revokeObjectURL = vi.fn();
    let nextAsset = 500;
    uploads.uploadImage.mockReset().mockImplementation(async () => ({ id: nextAsset++ }));
    request.mockImplementation(async (path: string, method?: string, body?: unknown) => {
      if (path === "/api/studio/career-credentials" && method === "POST") return { id: 1, revision: 1, ...(body as object) } as never;
      return answer(path, method, body);
    });
    const { container } = render(<ExperienceEditor id="1" />);
    await screen.findByRole("heading", { name: /Add several certificates/ });
    const input = container.querySelector<HTMLInputElement>('input[type="file"][multiple]')!;
    await userEvent.setup({ applyAccept: false }).upload(input, [new File(["a"], "cloud-practitioner.png", { type: "image/png" }), new File(["b"], "IMG_0001.jpg", { type: "image/jpeg" }),
      new File(["c"], "notes.pdf", { type: "application/pdf" })]);
    expect(screen.getByText(/notes.pdf: JPEG, PNG or WebP only/)).toBeInTheDocument();
    expect(screen.getByLabelText("Credential name for certificate 1")).toHaveValue("Cloud practitioner");
    await userEvent.type(screen.getByLabelText("Issuer for certificate 1"), "Existing Co");
    await userEvent.type(screen.getByLabelText("Year issued for certificate 1"), "20x23");
    await userEvent.click(screen.getByRole("button", { name: "Create 2 drafts" }));
    // The second has no name (a camera file name): nothing is sent until it has one.
    expect(await screen.findByText("Enter the credential's name.")).toBeInTheDocument();
    expect(uploads.uploadImage).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText("Credential name for certificate 2"), "First aid");
    await userEvent.click(screen.getByRole("button", { name: "Create 2 drafts" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-credentials", "POST", expect.objectContaining({
      title: "Cloud practitioner", organization: 1, issued_year: 2023, issued_precision: "year", media_asset_id: 500, status: "draft", slug: "cloud-practitioner" })));
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/career-credentials", "POST", expect.objectContaining({
      title: "First aid", organization: null, issued_year: null, issued_precision: "", media_asset_id: 501 })));
    expect(uploads.uploadImage).toHaveBeenCalledWith(expect.any(File), { alt: "Certificate: Cloud practitioner" });
    await waitFor(() => expect(screen.queryByRole("table", { name: "Certificates to create" })).not.toBeInTheDocument());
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
