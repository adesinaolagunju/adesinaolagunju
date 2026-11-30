import { describe, expect, it } from "vitest";
import { toLocalDateTime, toUtcDateTime } from "@/lib/dates";

describe("local date conversion", () => {
  it("turns null into an empty value", () => {
    expect(toLocalDateTime(null)).toBe("");
    expect(toUtcDateTime("", null)).toBeNull();
  });

  it("returns the original timestamp when the local value is unchanged", () => {
    const original = "2026-03-08T12:34:00Z";
    expect(toUtcDateTime(toLocalDateTime(original), original)).toBe(original);
  });

  it("normalises an edited local value to UTC", () => {
    const converted = toUtcDateTime("2026-03-08T12:34", null);
    expect(converted).toBe(new Date("2026-03-08T12:34").toISOString());
  });
});
