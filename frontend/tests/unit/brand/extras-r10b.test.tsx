import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("next/image", () => ({ default: () => null }));

import { HomepageContent } from "@/components/public/homepage";
import { FaqSection } from "@/components/public/faq";
import { parseLayout, type Homepage } from "@/lib/public-home";
import { DEFAULT_STEPS, faqsFor, parseExtras, parseStats } from "@/lib/extras";
import { collectionPath, detailPath } from "@/lib/studio-allowlist";
import { tagsForWrite } from "@/lib/public-revalidation";
import { PUBLIC_TAGS } from "@/lib/public-tags";

describe("extras (R10 part 2)", () => {
  it("drops entries without their required text, bad scopes and unsafe links", () => {
    const extras = parseExtras({
      process_steps: [{ title: "Scope", description: "Agree goals." }, { title: " " }],
      faqs: [{ question: "Remote?", answer: "Yes.", scope: "contact" }, { question: "No answer", answer: "" }, { question: "Q", answer: "A", scope: "blog" }],
      awards: [{ title: "Best teacher", issuer: "AiCE", year: 2025, url: "javascript:alert(1)" }, { title: "" }],
      languages: [{ name: "Yoruba", proficiency: "native", proficiency_label: "Native" }, { name: "" }],
    });
    expect(extras.process_steps).toEqual([{ title: "Scope", description: "Agree goals." }]);
    expect(extras.faqs.map((item) => item.scope)).toEqual(["contact", "general"]);
    expect(extras.awards).toEqual([{ title: "Best teacher", issuer: "AiCE", year: 2025, description: "", url: "" }]);
    expect(extras.languages).toHaveLength(1);
    expect(parseExtras(null)).toEqual({ process_steps: [], faqs: [], awards: [], languages: [] });
    expect(parseStats([{ value: "120", suffix: "+", label: "Students" }, { value: "", label: "x" }, "x"])).toEqual([{ value: "120", suffix: "+", label: "Students" }]);
  });

  it("each page gets its own and the general questions, in order", () => {
    const faqs = [{ question: "A", answer: "1", scope: "services" as const }, { question: "B", answer: "2", scope: "general" as const },
      { question: "C", answer: "3", scope: "contact" as const }];
    expect(faqsFor(faqs, "services").map((item) => item.question)).toEqual(["A", "B"]);
    expect(faqsFor(faqs, "contact").map((item) => item.question)).toEqual(["B", "C"]);
    expect(DEFAULT_STEPS.map((step) => step.title)).toEqual(["Enquiry", "Scoping call", "Proposal", "Build", "Handover"]);
  });

  it("the FAQ is a disclosure list: closed until the question is pressed; paragraphs kept", async () => {
    render(<FaqSection id="faq" title="Frequently asked questions" items={[{ question: "Remote?", answer: "Yes.\n\nAnywhere.", scope: "general" }]} />);
    const answer = screen.getByText("Anywhere.");
    expect(answer).not.toBeVisible();
    await userEvent.click(screen.getByText("Remote?"));
    expect(answer).toBeVisible();
    expect(screen.getByText("Yes.").tagName).toBe("P");
    const { container } = render(<FaqSection id="none" title="x" items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("the stats band shows value and suffix with their label, up to the block limit", () => {
    const data = { name: "Fixture author", headline: "", bio: "", portrait: null, projects: [], articles: [], photos: [], initiatives: [],
      programmes: [], milestones: [], philosophy: null, enquiry_url: "", brand_statement: [], highlights: [], closing_invitation: "",
      story_excerpt: "", pillars: [], layout: parseLayout([{ kind: "stats", title: "In numbers", intro: "", limit: 2 }]), services: [],
      skill_groups: [], credentials: [], gallery: [], testimonials: [],
      stats: [{ value: "120", suffix: "+", label: "Students taught" }, { value: "5", suffix: "", label: "Products" }, { value: "9", suffix: "", label: "Talks" }] } satisfies Homepage;
    render(<HomepageContent data={data} />);
    expect(screen.getByRole("heading", { level: 2, name: "In numbers" })).toBeInTheDocument();
    expect(screen.getByText("Students taught").closest("div")).toHaveTextContent("Students taught120+");
    expect(screen.queryByText("Talks")).toBeNull();
  });

  it("the Studio reaches the five lists; their writes expire the editorial pages", () => {
    for (const kind of ["stats", "process-steps", "faqs", "awards", "languages"]) {
      expect(collectionPath(`editorial-${kind}`)).toBe(`/api/v1/admin/editorial/${kind}`);
      expect(detailPath(`editorial-${kind}`, "3")).toBe(`/api/v1/admin/editorial/${kind}/3`);
      expect(tagsForWrite(`/api/v1/admin/editorial/${kind}/3`)).toEqual([PUBLIC_TAGS.editorial]);
    }
  });
});
