import { describe, expect, it } from "vitest";
import type { PublicProjectSummary } from "@/lib/portfolio";
import { frameFor, workStats } from "@/lib/portfolio-view";

const project = (extra: Partial<PublicProjectSummary>) => ({ is_ongoing: false, work_type: "independent", technologies: [], ...extra }) as PublicProjectSummary;

describe("Work helpers (R7)", () => {
  it("frames mobile apps in a phone and everything else in a browser", () => {
    expect(frameFor({ operating_system: "Android, iOS" })).toBe("phone");
    expect(frameFor({ operating_system: "iPadOS" })).toBe("phone");
    expect(frameFor({ operating_system: "Web" })).toBe("browser");
    expect(frameFor({ operating_system: "Windows" })).toBe("browser");
    expect(frameFor({ operating_system: "" })).toBe("browser");
    expect(frameFor({ operating_system: "Bios tool" })).toBe("browser"); // "ios" inside a word is not iOS
  });

  it("counts only what is published and leaves out zeros", () => {
    const tech = (slug: string) => ({ slug, name: slug });
    expect(workStats({ projects: [
      project({ is_ongoing: true, work_type: "client", technologies: [tech("django"), tech("react")] as never }),
      project({ technologies: [tech("django")] as never }),
    ] })).toEqual([
      { value: 2, label: "case studies" }, { value: 1, label: "ongoing" }, { value: 1, label: "client project" }, { value: 2, label: "technologies" },
    ]);
    expect(workStats({ projects: [project({})] })).toEqual([{ value: 1, label: "case study" }]);
    expect(workStats({ projects: [] })).toEqual([]);
  });
});
