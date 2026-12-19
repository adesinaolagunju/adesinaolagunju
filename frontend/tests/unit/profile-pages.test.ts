import { describe, expect, it } from "vitest";
import type { PublicExperience } from "@/lib/career";
import { groupRoles, initialsOf, paragraphsOf, skillUse, valueItems } from "@/lib/profile-pages";

function role(slug: string, organization: string | null, skills: string[] = [], extra: Partial<PublicExperience> = {}): PublicExperience {
  return {
    slug, role: `Role ${slug}`, organization, employment_type: "", location: null, summary: "", achievements: [],
    is_current: false, is_redacted: false, start_precision: "year", start_year: 2020, start_month: null, start_day: null,
    end_precision: "", end_year: null, end_month: null, end_day: null, verified_url: null,
    skills: skills.map((name) => ({ slug: name.toLowerCase(), name })), media: null, ...extra,
  } as PublicExperience;
}

describe("Experience helpers (R7)", () => {
  it("groups consecutive roles at the same organisation, never redacted ones", () => {
    const groups = groupRoles([role("a", "AiCE"), role("b", "AiCE"), role("c", "Other"), role("d", "AiCE"),
      role("e", null), role("f", null), role("g", "Secret", [], { is_redacted: true }), role("h", "Secret", [], { is_redacted: true })]);
    expect(groups.map((group) => [group.organization, group.roles.map((item) => item.slug)])).toEqual([
      ["AiCE", ["a", "b"]], ["Other", ["c"]], ["AiCE", ["d"]], [null, ["e"]], [null, ["f"]], [null, ["g"]], [null, ["h"]],
    ]);
  });

  it("counts how many roles use each skill", () => {
    const use = skillUse([role("a", "X", ["Python", "Django"]), role("b", "Y", ["Python"])]);
    expect(Object.fromEntries(use)).toEqual({ python: 2, django: 1 });
  });

  it("makes monogram initials without punctuation", () => {
    expect(initialsOf("Ajobabalaje Labs Ltd")).toBe("AL");
    expect(initialsOf("(Self-employed)")).toBe("S");
    expect(initialsOf("Ọbáfẹ́mi Awólọ́wọ̀ University")).toBe("ỌA");
  });
});

describe("About helpers (R7)", () => {
  it("splits a body into paragraphs on blank lines and keeps single line breaks", () => {
    expect(paragraphsOf("One\nstill one\n\n  Two  \n\n\n")).toEqual(["One\nstill one", "Two"]);
    expect(paragraphsOf("")).toEqual([]);
  });

  it("turns a short list of values into tiles, and leaves sentences alone", () => {
    expect(valueItems("Truth · Courage · Service")).toEqual(["Truth", "Courage", "Service"]);
    expect(valueItems("Truth\nCourage")).toEqual(["Truth", "Courage"]);
    expect(valueItems("I believe in honest work.")).toBeNull();
    expect(valueItems(`A long sentence that is clearly more than sixty characters long, really · Short`)).toBeNull();
  });
});
