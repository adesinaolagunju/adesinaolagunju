import { describe, expect, it } from "vitest";
import { describeOrgUsage, describeSkillUsage, duplicateGroups, mergeSummary, orgKey, orgUsage, skillUsage, suggestKeep, type CareerUsage } from "@/lib/career-tools";

const usage: CareerUsage = {
  organizations: { 1: { experiences: 2, education: 0, credentials: 1 }, 3: { experiences: 0, education: 1, credentials: 0 } },
  skills: { 9: { projects: 1, experiences: 0, credentials: 0, services: 2 } },
};

describe("orgKey and duplicateGroups", () => {
  it("ignores case, accents, punctuation, '&' and legal forms", () => {
    expect(orgKey("ACME Limited")).toBe("acme");
    expect(orgKey("The Acme Co., Ltd.")).toBe("acme");
    expect(orgKey("Société Générale")).toBe("societe generale");
    expect(orgKey("Smith & Sons")).toBe(orgKey("Smith and Sons"));
    // A name made only of noise words keeps them, so it is not empty.
    expect(orgKey("The Company")).toBe("the company");
  });

  it("groups likely duplicates, including a one-letter typo in a long name", () => {
    const orgs = [{ id: 1, name: "Acme Ltd" }, { id: 2, name: "Globex" }, { id: 3, name: "ACME Limited" }, { id: 4, name: "Universty of Lagos" },
      { id: 5, name: "University of Lagos" }, { id: 6, name: "Initech" }];
    expect(duplicateGroups(orgs).map((group) => group.map((org) => org.id))).toEqual([[1, 3], [4, 5]]);
  });

  it("does not treat short different names as typos", () => {
    expect(duplicateGroups([{ id: 1, name: "IBM" }, { id: 2, name: "IBX" }])).toEqual([]);
  });
});

describe("usage wording", () => {
  it("describes organisations and skills in plain words", () => {
    expect(describeOrgUsage(orgUsage(usage, 1))).toBe("2 jobs · 1 credential");
    expect(describeOrgUsage(orgUsage(usage, 3))).toBe("1 education entry");
    expect(describeOrgUsage(orgUsage(usage, 99))).toBe("Not used");
    expect(describeSkillUsage(skillUsage(usage, 9))).toBe("Used in 1 project, 2 services");
    expect(describeSkillUsage(skillUsage(null, 9))).toBe("Not used yet");
  });

  it("copes with a malformed usage reply", () => {
    expect(describeOrgUsage(orgUsage({} as CareerUsage, 1))).toBe("Not used");
  });
});

describe("suggestKeep and mergeSummary", () => {
  it("keeps the most used, then the published, then the one with a website, then the oldest", () => {
    expect(suggestKeep([{ id: 3 }, { id: 1 }], usage).id).toBe(1);
    expect(suggestKeep([{ id: 7, status: "draft" }, { id: 8, status: "published" }], usage).id).toBe(8);
    expect(suggestKeep([{ id: 7, website: "" }, { id: 8, website: "https://x.example" }], usage).id).toBe(8);
    expect(suggestKeep([{ id: 8 }, { id: 7 }], usage).id).toBe(7);
  });

  it("says how many entries move and how many organisations go", () => {
    expect(mergeSummary("Acme", [{ id: 1 }, { id: 3 }], usage)).toBe("4 entries move to “Acme”. The other 2 organisations are deleted. This cannot be undone.");
    expect(mergeSummary("Acme", [{ id: 3 }], usage)).toBe("1 entry moves to “Acme”. The other organisation is deleted. This cannot be undone.");
  });
});
