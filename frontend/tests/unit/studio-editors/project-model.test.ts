import { describe, expect, it } from "vitest";
import { emptyProject, linkValue, payloadFor, projectFrom, withLinkValue } from "@/components/admin/work/project-model";

describe("case study model", () => {
  it("builds a create payload with the profile and drops empty sections", () => {
    const project = { ...emptyProject(), title: "Ledger", slug: "ledger", sections: [
      { kind: "problem", slug: "problem", title: "Problem", body: "Books did not balance.", position: 0, status: "draft" },
      { kind: "custom", slug: "features", title: "Features", body: "  ", position: 1, status: "draft" },
    ] };
    const payload = payloadFor(project, 7);
    expect(payload.profile).toBe(7);
    expect(payload.expected_revision).toBeUndefined();
    expect((payload.sections as unknown[]).length).toBe(1);
  });

  it("uses the revision for an update and keeps section ids", () => {
    const project = projectFrom({ id: 3, revision: 4, title: "Ledger", slug: "ledger", sections: [{ id: 9, kind: "problem", title: "Problem", body: "x", position: 0 }] }, null);
    const payload = payloadFor(project, 7);
    expect(payload.expected_revision).toBe(4);
    expect(payload.profile).toBeUndefined();
    expect((payload.sections as { id?: number }[])[0].id).toBe(9);
  });

  it("maps the live and repository URLs onto links and back", () => {
    let project = emptyProject();
    project = withLinkValue(project, "demo", "https://example.test/live");
    project = withLinkValue(project, "repository", "https://example.test/repo");
    expect(linkValue(project, "demo")).toBe("https://example.test/live");
    project = withLinkValue(project, "demo", "");
    expect(linkValue(project, "demo")).toBe("");
    expect(linkValue(project, "repository")).toBe("https://example.test/repo");
  });
});
