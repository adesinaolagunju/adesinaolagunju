import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { exportHref, fileProblem, groupItems, initialSelection, previewSummary, resultSummary, type ImportItem } from "@/lib/portability";

const studio = vi.hoisted(() => ({ request: vi.fn(), toast: vi.fn() }));
vi.mock("@/lib/studio-client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/studio-client")>()), studioRequest: studio.request }));
vi.mock("@/components/admin/studio-shell", () => ({ useStudioToast: () => studio.toast }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { ImportExportPanel } from "@/components/admin/import-export-panel";

const item = (key: string, kind: ImportItem["kind"], state: ImportItem["state"], title = key, note = ""): ImportItem =>
  ({ key, kind, title, detail: `${title} detail`, state, note, data: { title } });

describe("import helpers", () => {
  const items = [item("a", "skill", "new"), item("b", "job", "duplicate", "b", "Already in your Studio."), item("c", "job", "new"), item("d", "credential", "problem")];

  it("groups in résumé order and ticks only new items", () => {
    expect(groupItems(items).map((group) => [group.kind, group.items.map((entry) => entry.key)])).toEqual([["job", ["b", "c"]], ["skill", ["a"]], ["credential", ["d"]]]);
    expect([...initialSelection(items)]).toEqual(["a", "c"]);
  });

  it("words the summaries", () => {
    expect(previewSummary(items)).toBe("4 items found: 2 new, 1 already in your Studio, 1 cannot be imported.");
    expect(previewSummary([item("a", "skill", "new")])).toBe("1 item found: 1 new.");
    expect(resultSummary({ created: { job: 2, education: 1, skill: 1, credential: 0, award: 0, language: 3 }, organizations_created: 1 }))
      .toBe("Imported as private drafts: 2 jobs, 1 education entry, 1 skill, 3 languages. 1 new organisation added.");
    expect(resultSummary({ created: { job: 0, education: 2, skill: 0, credential: 0, award: 0, language: 0 }, organizations_created: 0 }))
      .toBe("Imported as private drafts: 2 education entries.");
  });

  it("checks the file before sending it, and builds the download links", () => {
    expect(fileProblem(new File(["{}"], "resume.json"))).toBe("");
    expect(fileProblem(new File(["x"], "cv.pdf"))).toMatch(/^Use a JSON Resume file/);
    expect(fileProblem(new File([], "empty.zip"))).toBe("The file is empty.");
    expect(exportHref(4, "all", true)).toBe("/api/studio/export?profile=4&kind=all&messages=1");
    expect(exportHref(4, "resume", true)).toBe("/api/studio/export?profile=4&kind=resume");
  });
});

describe("ImportExportPanel", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    studio.request.mockReset(); studio.toast.mockReset(); fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reads a file, shows what was found, and imports the ticked items as drafts", async () => {
    const found = [item("job-0", "job", "new", "Lead engineer"), item("job-1", "job", "duplicate", "Engineer", "Already in your Studio."),
      item("credential-2", "credential", "problem", "Old cert", "No issue date: add this credential by hand."), item("language-3", "language", "new", "Yoruba")];
    fetchMock.mockImplementation(async (url: string) => url === "/api/admin/csrf"
      ? Response.json({ token: "t" })
      : Response.json({ source: "LinkedIn export", items: found }));
    studio.request.mockImplementation(async (path: string) => {
      if (path === "/api/studio/profiles") return { results: [{ id: 7 }] };
      if (path === "/api/studio/import/apply") return { created: { job: 1, education: 0, skill: 0, credential: 0, award: 0, language: 0 }, organizations_created: 0 };
      throw new Error(path);
    });
    render(<ImportExportPanel />);
    const input = await screen.findByLabelText("File to import");
    await waitFor(() => expect(input).toBeEnabled());
    expect(screen.getByRole("link", { name: "Download everything" })).toHaveAttribute("href", "/api/studio/export?profile=7&kind=all");
    await userEvent.click(screen.getByLabelText(/Include inbox messages/));
    expect(screen.getByRole("link", { name: "Download everything" })).toHaveAttribute("href", "/api/studio/export?profile=7&kind=all&messages=1");

    await userEvent.upload(input, new File(["PK"], "Basic_LinkedInDataExport.zip", { type: "application/zip" }));
    expect(await screen.findByText(/4 items found: 2 new, 1 already in your Studio, 1 cannot be imported\./)).toBeInTheDocument();
    const [, upload] = fetchMock.mock.calls.find(([url]) => url === "/api/studio/import/preview")!;
    expect((upload.body as FormData).get("profile")).toBe("7");
    expect(screen.getByLabelText(/Lead engineer/)).toBeChecked();
    expect(screen.getByLabelText(/^Engineer/)).not.toBeChecked();
    expect(screen.getByLabelText(/Old cert/)).toBeDisabled();
    expect(screen.getByText(/No issue date: add this credential by hand\./)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText(/Yoruba/));
    await userEvent.click(screen.getByRole("button", { name: "Import 1 as draft" }));

    expect(studio.request).toHaveBeenCalledWith("/api/studio/import/apply", "POST", { profile: 7, items: [{ kind: "job", data: { title: "Lead engineer" } }] });
    const result = await screen.findByText("Imported as private drafts: 1 job.");
    expect(within(result.closest("[role=status]") as HTMLElement).getByRole("link", { name: "Jobs" })).toHaveAttribute("href", "/admin/experience?tab=jobs");
    expect(studio.toast).toHaveBeenCalledWith("Imported as private drafts: 1 job.");
  });

  it("shows why a file cannot be read", async () => {
    fetchMock.mockImplementation(async (url: string) => url === "/api/admin/csrf"
      ? Response.json({ token: "t" })
      : Response.json({ error: "No LinkedIn files found in this ZIP." }, { status: 400 }));
    studio.request.mockResolvedValue({ results: [{ id: 7 }] });
    render(<ImportExportPanel />);
    const input = await screen.findByLabelText("File to import");
    await waitFor(() => expect(input).toBeEnabled());
    await userEvent.upload(input, new File(["PK"], "photos.zip", { type: "application/zip" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No LinkedIn files found in this ZIP.");
    await userEvent.setup({ applyAccept: false }).upload(input, new File(["x"], "cv.pdf", { type: "application/pdf" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Use a JSON Resume file/);
  });
});
