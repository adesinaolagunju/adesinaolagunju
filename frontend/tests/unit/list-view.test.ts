import { describe, expect, it } from "vitest";
import { filterAndSort, shortDate, statusCounts } from "@/lib/list-view";

const now = Date.parse("2026-06-01T00:00:00Z");
const items = [
  { id: 1, title: "beta", status: "published", publishAt: "2026-01-01T00:00:00Z", updated: "2026-02-01" },
  { id: 2, title: "Alpha", status: "draft", updated: "2026-03-01", meta: "Django" },
  { id: 3, title: "Gamma", status: "published", publishAt: "2027-01-01T00:00:00Z", updated: "2026-01-01" },
  { id: 4, title: "Delta", status: "archived", updated: "2026-04-01" },
];

describe("list helpers (R8 part 2)", () => {
  it("counts by what the owner sees", () => {
    expect(statusCounts(items, now)).toEqual({ live: 1, scheduled: 1, draft: 1, archived: 1 });
  });
  it("sorts by edit time, title (case-insensitive) or status", () => {
    const run = (sort: "updated" | "title" | "status") => filterAndSort(items, { query: "", status: "", sort, now }).map((item) => item.id);
    expect(run("updated")).toEqual([4, 2, 1, 3]);
    expect(run("title")).toEqual([2, 1, 4, 3]);
    expect(run("status")).toEqual([1, 3, 2, 4]);
  });
  it("needs every search word in the title or meta, and filters by status", () => {
    expect(filterAndSort(items, { query: "alp djan", status: "", sort: "title", now }).map((item) => item.id)).toEqual([2]);
    expect(filterAndSort(items, { query: "", status: "scheduled", sort: "title", now }).map((item) => item.id)).toEqual([3]);
  });
  it("applies extra filters, ignoring an empty choice", () => {
    const filters = [{ id: "even", label: "Even", options: [], values: (item: { id: number }) => [item.id % 2 ? "odd" : "even"] }];
    expect(filterAndSort(items, { query: "", status: "", sort: "title", filters, chosen: { even: "even" }, now }).map((item) => item.id)).toEqual([2, 4]);
    expect(filterAndSort(items, { query: "", status: "", sort: "title", filters, chosen: { even: "" }, now })).toHaveLength(4);
  });
  it("formats dates briefly", () => {
    expect(shortDate("2026-03-12T10:00:00Z")).toBe("12 Mar 2026");
    expect(shortDate("")).toBe("");
  });
});
