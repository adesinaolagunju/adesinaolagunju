import { describe, expect, it } from "vitest";
import { articleUpdatedAt } from "@/lib/article-dates";

describe("articleUpdatedAt (the Updated line and og:modified_time)", () => {
  const day = 86_400_000;
  const published = "2026-03-01T10:00:00Z";

  it("is shown when the update is more than a day after publishing", () => {
    const updated = new Date(Date.parse(published) + 3 * day).toISOString();
    expect(articleUpdatedAt({ published_at: published, updated_at: updated })).toBe(updated);
  });

  it("is hidden within a day of publishing, including the same instant", () => {
    expect(articleUpdatedAt({ published_at: published, updated_at: published })).toBeNull();
    expect(articleUpdatedAt({ published_at: published, updated_at: new Date(Date.parse(published) + 3600_000).toISOString() })).toBeNull();
  });

  it("is hidden when the update is earlier than publishing or missing", () => {
    expect(articleUpdatedAt({ published_at: published, updated_at: "2020-01-01T00:00:00Z" })).toBeNull();
    expect(articleUpdatedAt({ published_at: published, updated_at: null })).toBeNull();
    expect(articleUpdatedAt({ published_at: null, updated_at: "2026-04-01T00:00:00Z" })).toBeNull();
  });

  it("ignores values that are not dates", () => {
    expect(articleUpdatedAt({ published_at: "not a date", updated_at: "2026-04-01T00:00:00Z" })).toBeNull();
  });
});
