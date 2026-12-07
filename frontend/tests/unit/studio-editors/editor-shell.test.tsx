import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EditorShell } from "@/components/admin/ui/editor-shell";

vi.mock("@/components/admin/status-chip", () => ({ StatusChip: () => null }));

const actions = { saveDraft: () => {}, publish: () => {}, unpublish: () => {} };

function bar(status: string, live: boolean): string[] {
  render(<EditorShell title="Item" status={status} live={live} dirty={false} actions={actions}><p>body</p></EditorShell>);
  return within(screen.getByRole("toolbar", { name: "Editor actions" })).getAllByRole("button").map((button) => button.textContent ?? "");
}

describe("EditorShell action bar", () => {
  it("a draft offers Save draft and Publish, and no Unpublish", () => {
    expect(bar("draft", false)).toEqual(["Save draft", "Publish"]);
    expect(screen.queryByRole("button", { name: "Unpublish" })).toBeNull();
  });

  it("a live item offers Update and Unpublish, with no Save draft", () => {
    expect(bar("published", true)).toEqual(["Update", "Unpublish"]);
    expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
  });

  it("a scheduled item (published but not yet live) also offers Update and Unpublish", () => {
    expect(bar("published", false)).toEqual(["Update", "Unpublish"]);
    expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
  });
});
