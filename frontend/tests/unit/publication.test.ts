import { describe, expect, it } from "vitest";
import { publicationDisplay, PUBLICATION_LABEL } from "@/lib/publication";

const now = Date.parse("2026-12-06T12:00:00Z");

describe("publicationDisplay", () => {
  it("shows drafts and archived items as such, whatever their time", () => {
    expect(publicationDisplay({ status: "draft", publish_at: null }, now)).toBe("draft");
    expect(publicationDisplay({ status: "draft", publish_at: "2026-01-01T00:00:00Z" }, now)).toBe("draft");
    expect(publicationDisplay({ status: "archived", publish_at: "2026-01-01T00:00:00Z" }, now)).toBe("archived");
  });

  it("shows published items with a future time as scheduled, and due items as live", () => {
    expect(publicationDisplay({ status: "published", publish_at: "2026-12-07T00:00:00Z" }, now)).toBe("scheduled");
    expect(publicationDisplay({ status: "published", publish_at: "2026-12-05T00:00:00Z" }, now)).toBe("live");
    expect(publicationDisplay({ status: "published", publish_at: null }, now)).toBe("live");
  });

  it("uses the four owner-facing labels", () => {
    expect(Object.values(PUBLICATION_LABEL)).toEqual(["Draft", "Scheduled", "Live", "Archived"]);
  });
});
