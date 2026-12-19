import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { DateWithPrecision, dateToText, textToDate, type DateValue } from "@/components/admin/ui/fields";
import { SlugField } from "@/components/admin/ui/slug";
import { EditorShell } from "@/components/admin/ui/editor-shell";
import { ListView, type ListItem } from "@/components/admin/ui/list-view";
import { slugify } from "@/lib/slug";

describe("slugify", () => {
  it("makes lowercase hyphenated ASCII slugs", () => {
    expect(slugify("Pan-Africanism & Unity!")).toBe("pan-africanism-unity");
    expect(slugify("  Café Résumé  ")).toBe("cafe-resume");
  });
});

describe("ConfirmProvider", () => {
  function Ask({ destructive = false, onResult }: { destructive?: boolean; onResult: (value: boolean) => void }) {
    const confirm = useConfirm();
    return <button type="button" onClick={async () => onResult(await confirm({ title: "Archive article?", description: "It will no longer be public.", confirmLabel: "Archive article", destructive }))}>Ask</button>;
  }

  it("resolves true when confirmed and gives the destructive button the red class", async () => {
    const onResult = vi.fn();
    render(<ConfirmProvider><Ask destructive onResult={onResult} /></ConfirmProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Ask" }));
    const confirm = await screen.findByRole("button", { name: "Archive article" });
    expect(confirm).toHaveClass("studio-danger-button");
    await userEvent.click(confirm);
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true));
  });

  it("resolves false on Escape and returns focus to the trigger", async () => {
    const onResult = vi.fn();
    render(<ConfirmProvider><Ask onResult={onResult} /></ConfirmProvider>);
    const trigger = screen.getByRole("button", { name: "Ask" });
    trigger.focus();
    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Archive article?" });
    expect(dialog).toBeInTheDocument();
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(trigger).toHaveFocus();
  });

  it("cancel resolves false", async () => {
    const onResult = vi.fn();
    render(<ConfirmProvider><Ask onResult={onResult} /></ConfirmProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Ask" }));
    await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false));
  });
});

describe("ConflictDialog", () => {
  it("offers Reload latest and copies the unsaved changes as JSON", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const onReload = vi.fn();
    render(<ConflictDialog open unsaved={{ title: "My draft" }} onReload={onReload} onClose={() => {}} />);
    expect(screen.getByText("This item was changed in another tab or device.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Copy my changes" }));
    expect(writeText).toHaveBeenCalledWith(JSON.stringify({ title: "My draft" }, null, 2));
    await userEvent.click(screen.getByRole("button", { name: "Reload latest" }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });
});

describe("SlugField", () => {
  function Harness({ initialTitle }: { initialTitle: string }) {
    const [title, setTitle] = useState(initialTitle);
    const [slug, setSlug] = useState("");
    const [manual, setManual] = useState(false);
    return <>
      <input aria-label="Title" value={title} onChange={(event) => setTitle(event.target.value)} />
      <SlugField title={title} value={slug} manual={manual} onChange={(value, isManual) => { setSlug(value); setManual(isManual); }} />
    </>;
  }

  it("follows the title until the owner edits the slug", async () => {
    render(<Harness initialTitle="" />);
    await userEvent.type(screen.getByLabelText("Title"), "Hello World");
    expect(screen.getByLabelText(/Address \(slug\)/)).toHaveValue("hello-world");
    await userEvent.clear(screen.getByLabelText(/Address \(slug\)/));
    await userEvent.type(screen.getByLabelText(/Address \(slug\)/), "my-own");
    await userEvent.type(screen.getByLabelText("Title"), " again");
    expect(screen.getByLabelText(/Address \(slug\)/)).toHaveValue("my-own");
  });
});

describe("DateWithPrecision", () => {
  it("converts between the precision and the stored partial date", () => {
    expect(dateToText({ precision: "year", year: 2020, month: null, day: null })).toBe("2020");
    expect(dateToText({ precision: "month", year: 2020, month: 5, day: null })).toBe("2020-05");
    expect(dateToText({ precision: "day", year: 2020, month: 5, day: 9 })).toBe("2020-05-09");
    expect(textToDate("day", "2020-05-09")).toEqual({ precision: "day", year: 2020, month: 5, day: 9 });
    expect(textToDate("month", "2020")).toEqual({ precision: "month", year: null, month: null, day: null });
  });

  it("switches precision and reports the new value", async () => {
    const changes: DateValue[] = [];
    function Harness() {
      const [value, setValue] = useState<DateValue>({ precision: "", year: null, month: null, day: null });
      return <DateWithPrecision label="Date" value={value} onChange={(next) => { changes.push(next); setValue(next); }} />;
    }
    render(<Harness />);
    await userEvent.selectOptions(screen.getByLabelText("Date precision"), "year");
    await userEvent.type(screen.getByRole("spinbutton"), "2019");
    expect(changes.at(-1)).toEqual({ precision: "year", year: 2019, month: null, day: null });
  });
});

describe("EditorShell", () => {
  const actions = { saveDraft: vi.fn(), publish: vi.fn(), unpublish: vi.fn(), schedule: vi.fn(), viewOnSite: "/insights/a" };

  it("says Publish for a draft and Update when live, and shows View on site only when live", () => {
    const { rerender } = render(<EditorShell title="Article" status="draft" dirty={false} actions={actions}>body</EditorShell>);
    expect(screen.getByRole("button", { name: "Publish" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View on site" })).toBeNull();
    rerender(<EditorShell title="Article" status="published" live dirty={false} actions={actions}>body</EditorShell>);
    expect(screen.getByRole("button", { name: "Update" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unpublish" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View on site" })).toHaveAttribute("href", "/insights/a");
  });

  it("warns before leaving while there are unsaved changes", () => {
    const { unmount } = render(<EditorShell title="Article" status="draft" dirty actions={actions}>body</EditorShell>);
    expect(screen.getByRole("status")).toHaveTextContent("Unsaved changes");
    const event = new Event("beforeunload", { cancelable: true }) as BeforeUnloadEvent;
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    unmount();
    const after = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });

  it("schedules only when a time is chosen", async () => {
    const schedule = vi.fn();
    render(<EditorShell title="Article" status="draft" dirty={false} actions={{ ...actions, schedule }}>body</EditorShell>);
    const button = screen.getByRole("button", { name: "Schedule" });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Publish at"), "2030-01-02T09:30");
    await userEvent.click(button);
    expect(schedule).toHaveBeenCalledWith("2030-01-02T09:30");
  });
});

describe("ListView", () => {
  const items: ListItem[] = [
    { id: 1, title: "Alpha", status: "draft", updated: "2026-01-01T00:00:00Z" },
    { id: 2, title: "Beta", status: "published", updated: "2026-02-01T00:00:00Z" },
    { id: 3, title: "Gamma", status: "published", updated: "2026-03-01T00:00:00Z" },
  ];
  const empty = { title: "Write your first article", body: "Articles appear on Insights.", actionLabel: "Write your first article", actionHref: "/admin/insights/new" };

  it("shows the friendly empty state with a primary action", () => {
    render(<ListView label="Insights" items={[]} rowHref={() => "/x"} empty={empty} />);
    expect(screen.getByRole("link", { name: "Write your first article" })).toHaveAttribute("href", "/admin/insights/new");
  });

  it("filters by status and runs a bulk action on the selected rows", async () => {
    const publish = vi.fn();
    render(<ListView label="Insights" items={items} rowHref={(item) => `/admin/insights/${item.id}`} empty={empty}
      bulkActions={[{ label: "Publish", run: publish }, { label: "Archive", destructive: true, run: vi.fn() }]} />);
    // Phase R8: chips use what the owner sees (Live, Scheduled, Draft, Archived) with a count.
    await userEvent.click(screen.getByRole("button", { name: "Live 2" }));
    expect(screen.getByRole("button", { name: "Live 2" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Alpha")).toBeNull();
    // Every row has an Edit button that opens its editor.
    expect(screen.getByRole("link", { name: "Edit Beta" })).toHaveAttribute("href", "/admin/insights/2");
    await userEvent.click(screen.getByLabelText("Select Beta"));
    await userEvent.click(screen.getByLabelText("Select Gamma"));
    await userEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(publish).toHaveBeenCalledWith([2, 3]);
  });

  it("opens the editor from a row link", () => {
    render(<ListView label="Insights" items={items} rowHref={(item) => `/admin/insights/${item.id}`} empty={empty} />);
    expect(screen.getByRole("link", { name: "Gamma" })).toHaveAttribute("href", "/admin/insights/3");
  });
});

describe("ListView (R8): cards, filters, row menu", () => {
  const empty = { title: "Add your first case study", body: "Case studies show your work.", where: "Shown on the Work page.", actionLabel: "Add your first case study", actionHref: "/admin/work/new" };
  const items: ListItem[] = [
    { id: 1, title: "Alpha", status: "draft", updated: "2026-01-01T00:00:00Z", meta: "Backend", featured: true },
    { id: 2, title: "Beta", status: "published", updated: "2026-02-01T00:00:00Z", meta: "Frontend", viewHref: "/work/beta" },
    { id: 3, title: "Gamma", status: "published", publishAt: "2999-01-01T00:00:00Z", updated: "2026-03-01T00:00:00Z", meta: "Backend" },
  ];
  const filters = [{ id: "featured", label: "Featured", options: [{ value: "yes", label: "Featured" }], values: (item: ListItem) => [item.featured ? "yes" : "no"] }];

  it("says where the content appears when the list is empty", () => {
    render(<ListView label="Case studies" items={[]} rowHref={() => "/x"} empty={empty} />);
    expect(screen.getByText("Shown on the Work page.")).toBeInTheDocument();
  });

  it("counts statuses, searches the meta line, and applies an extra filter", async () => {
    render(<ListView label="Case studies" items={items} rowHref={(item) => `/admin/work/${item.id}`} empty={empty} filters={filters} />);
    expect(screen.getByRole("button", { name: "Scheduled 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Archived/ })).toBeNull();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search" }), "backend");
    expect(screen.queryByRole("link", { name: "Beta" })).toBeNull();
    expect(screen.getByRole("link", { name: "Gamma" })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Featured" }), "yes");
    expect(screen.queryByRole("link", { name: "Gamma" })).toBeNull();
    expect(screen.getByRole("link", { name: "Alpha" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Featured" })).toBeInTheDocument();
  });

  it("switches to cards and remembers it; the title link keeps the exact title", async () => {
    const { unmount } = render(<ListView label="Case studies" storageKey="unit-cards" items={items} rowHref={(item) => `/admin/work/${item.id}`} empty={empty} />);
    await userEvent.click(screen.getByRole("button", { name: "Cards" }));
    expect(screen.getByRole("button", { name: "Cards" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("link", { name: "Beta" })).toHaveAttribute("href", "/admin/work/2");
    unmount();
    render(<ListView label="Case studies" storageKey="unit-cards" items={items} rowHref={(item) => `/admin/work/${item.id}`} empty={empty} />);
    expect(screen.getByRole("button", { name: "Cards" })).toHaveAttribute("aria-pressed", "true");
  });

  it("the ⋯ menu edits, views on the site and runs an action on one item", async () => {
    const unpublish = vi.fn();
    render(<ListView label="Case studies" storageKey="unit-menu" items={items} rowHref={(item) => `/admin/work/${item.id}`} empty={empty}
      bulkActions={[{ label: "Unpublish", run: unpublish }]} />);
    await userEvent.click(screen.getByRole("button", { name: "More actions for Beta" }));
    expect(await screen.findByRole("menuitem", { name: "View on site" })).toHaveAttribute("href", "/work/beta");
    expect(screen.getByRole("menuitem", { name: "Edit" })).toHaveAttribute("href", "/admin/work/2");
    await userEvent.click(screen.getByRole("menuitem", { name: "Unpublish" }));
    expect(unpublish).toHaveBeenCalledWith([2]);
  });
});
