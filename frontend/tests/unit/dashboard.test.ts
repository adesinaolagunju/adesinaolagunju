import { describe, expect, it } from "vitest";
import { attentionGroups, greeting, nextSteps, weekTrend } from "@/lib/dashboard";

const item = (reason_code: string, id = 1) => ({ kind: "article", id, title: "T", reason_code, reason_text: "", fix_url: "/admin/insights/1" });

describe("dashboard helpers (R8)", () => {
  it("groups attention items in a fixed order and keeps unknown reasons", () => {
    const groups = attentionGroups([item("scheduled"), item("missing_project_meta"), item("site_offline"), item("brand_new_reason"), item("scheduled", 2)]);
    expect(groups.map((group) => group.reason)).toEqual(["site_offline", "missing_project_meta", "scheduled", "brand_new_reason"]);
    expect(groups[2].items).toHaveLength(2);
    expect(groups[1].title).toBe("Case studies without a search description");
    expect(groups[3].title).toBe("Brand new reason");
  });

  it("picks the heaviest undone checks", () => {
    const checks = [
      { key: "a", label: "A", weight: 5, done: false, fix_url: "/admin/a" },
      { key: "b", label: "B", weight: 15, done: true, fix_url: "/admin/b" },
      { key: "c", label: "C", weight: 10, done: false, fix_url: "/admin/c" },
    ];
    expect(nextSteps(checks, 3).map((check) => check.key)).toEqual(["c", "a"]);
    expect(nextSteps(checks, 1)).toHaveLength(1);
  });

  it("greets by the time of day", () => {
    expect(greeting(new Date(2026, 0, 1, 9))).toBe("Good morning");
    expect(greeting(new Date(2026, 0, 1, 13))).toBe("Good afternoon");
    expect(greeting(new Date(2026, 0, 1, 20))).toBe("Good evening");
  });

  it("describes the weekly trend only when there is something to compare", () => {
    expect(weekTrend(112, 100)).toEqual({ direction: "up", text: "+12% on last week" });
    expect(weekTrend(50, 100)).toEqual({ direction: "down", text: "-50% on last week" });
    expect(weekTrend(10, 0).direction).toBe("flat");
    expect(weekTrend(10, 10).direction).toBe("flat");
  });
});

import { matchCommands, STUDIO_NAV_ITEMS } from "@/components/admin/studio-nav";

describe("Studio command palette matching (R8)", () => {
  const items = [{ label: "Testimonials", keywords: ["reviews"] }, { label: "New article" }, { label: "Appearance", keywords: ["theme", "colours"] }];
  it("matches word starts in labels before keywords, and needs every word", () => {
    expect(matchCommands(items, "new").map((item) => item.label)).toEqual(["New article"]);
    expect(matchCommands(items, "col").map((item) => item.label)).toEqual(["Appearance"]);
    expect(matchCommands(items, "new theme")).toEqual([]);
    expect(matchCommands(items, "")).toHaveLength(3);
  });
  it("every Studio screen has an icon and a unique address", () => {
    expect(new Set(STUDIO_NAV_ITEMS.map((item) => item.href)).size).toBe(STUDIO_NAV_ITEMS.length);
    expect(STUDIO_NAV_ITEMS.every((item) => item.icon)).toBe(true);
  });
});
