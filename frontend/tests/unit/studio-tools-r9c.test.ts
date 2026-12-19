import { describe, expect, it } from "vitest";
import { milestoneDate, timelineOrder, yearBetween } from "@/lib/timeline";
import { DRAFT_MAX_AGE_MS, clearDraft, draftTime, readDraft, writeDraft } from "@/lib/draft-recovery";
import { rowProblem, rowsFromFiles } from "@/components/admin/experience/credential-bulk-upload";
import { articleChecks } from "@/lib/editor-checks";

const m = (id: number, position: number, year: number | null, extra: Record<string, unknown> = {}) =>
  ({ id, position, date_precision: year ? "year" : "", year, month: null, day: null, ...extra });

describe("timeline", () => {
  it("orders by date, then saved position; undated last", () => {
    const items = [m(1, 0, null), m(2, 1, 2024), m(3, 2, 2012), m(4, 3, 2019, { date_precision: "month", month: 5 }), m(5, 4, 2019)];
    expect(timelineOrder(items).map((item) => item.id)).toEqual([3, 5, 4, 2, 1]);
  });

  it("writes dates at their precision", () => {
    expect(milestoneDate(m(1, 0, 2019))).toBe("2019");
    expect(milestoneDate(m(1, 0, 2019, { date_precision: "month", month: 3 }))).toBe("March 2019");
    expect(milestoneDate(m(1, 0, 2019, { date_precision: "day", month: 3, day: 4 }))).toBe("4 March 2019");
    expect(milestoneDate(m(1, 0, null))).toBe("No date");
  });

  it("suggests a year that fits where a milestone is added", () => {
    expect(yearBetween(m(1, 0, 2012), m(2, 1, 2020))).toBe(2016);
    expect(yearBetween(m(1, 0, 2019), m(2, 1, 2020))).toBe(2019);
    expect(yearBetween(m(1, 0, 2019), null, 2026)).toBe(2026);
    expect(yearBetween(null, m(2, 1, 2010))).toBe(2010);
    expect(yearBetween(null, null)).toBeNull();
  });
});

function memoryStore() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); }, removeItem: (key: string) => { data.delete(key); }, data };
}

describe("draft recovery storage", () => {
  it("writes, reads and clears a copy", () => {
    const store = memoryStore();
    writeDraft("work:1", { title: "Unsaved" }, 3, store, new Date("2026-12-19T10:00:00Z"));
    expect(readDraft<{ title: string }>("work:1", store, Date.parse("2026-12-19T11:00:00Z"))).toEqual({ savedAt: "2026-12-19T10:00:00.000Z", revision: 3, value: { title: "Unsaved" } });
    clearDraft("work:1", store);
    expect(readDraft("work:1", store)).toBeNull();
  });

  it("drops copies that are too old or unreadable", () => {
    const store = memoryStore();
    writeDraft("work:1", { title: "Old" }, 1, store, new Date("2026-01-01T00:00:00Z"));
    expect(readDraft("work:1", store, Date.parse("2026-01-01T00:00:00Z") + DRAFT_MAX_AGE_MS + 1)).toBeNull();
    expect(store.data.size).toBe(0);
    store.setItem("studio:draft:work:2", "{not json");
    expect(readDraft("work:2", store)).toBeNull();
    expect(readDraft("work:3", null)).toBeNull();
  });

  it("says when the copy was made", () => {
    const now = new Date("2026-12-19T15:00:00");
    expect(draftTime(new Date("2026-12-19T14:32:00").toISOString(), now)).toBe("at 14:32");
    expect(draftTime(new Date("2026-03-03T09:05:00").toISOString(), now)).toBe("on 3 March at 09:05");
  });
});

describe("bulk certificates", () => {
  it("names each row from its file and checks the year", () => {
    const [row] = rowsFromFiles([new File(["x"], "aws-solutions-architect_2023.png", { type: "image/png" })], 1);
    expect(row.title).toBe("Aws solutions architect 2023");
    expect(rowProblem(row)).toBe("");
    expect(rowProblem({ ...row, title: " " })).toBe("Enter the credential's name.");
    expect(rowProblem({ ...row, year: "1800" }, 2026)).toBe("Enter a year between 1950 and 2027, or leave it empty.");
    expect(rowProblem({ ...row, year: "2024" }, 2026)).toBe("");
  });
});

describe("article checks: a draft topic", () => {
  it("says the topic is published with the article", () => {
    const checks = articleChecks({ title: "T", excerpt: "E", meta_description: "", category: 3, plain_text_length: 0, topic_draft: "Essays" }, null);
    expect(checks.find((check) => check.key === "topic")).toMatchObject({ tone: "info", text: "The topic “Essays” is a draft. Publishing the article publishes the topic too." });
  });
});
