import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("next/image", () => ({ default: () => null }));

import { HomepageContent } from "@/components/public/homepage";
import { TestimonialCard, TestimonialSection } from "@/components/public/testimonials";
import { LAUNCH_LAYOUT, parseLayout, type Homepage } from "@/lib/public-home";
import { formatPrice, parsePrice } from "@/lib/price";
import { collectionPath, detailPath } from "@/lib/studio-allowlist";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { tagsForWrite } from "@/lib/public-revalidation";
import { parseFeatures } from "@/lib/public-site";
import { authorLine, parseTestimonials, type Testimonial } from "@/lib/testimonials";

const ADA: Testimonial = { slug: "ada", quote: "Clear, calm and fast.", author_name: "Ada Obi", author_role: "CTO", author_company: "Acme",
  author_url: "https://www.linkedin.com/in/ada", photo: null, relationship: "client", project: "aice", service: null, year: 2025, featured: true };

describe("service prices (R10)", () => {
  it("formats naira, dollars or both, with the unit", () => {
    expect(formatPrice({ mode: "from", ngn: 500000, usd: 350, unit: "project", note: "" })).toEqual({ amount: "From ₦500,000 / $350", unit: "per project" });
    expect(formatPrice({ mode: "from", ngn: 1500000, usd: null, unit: "month", note: "" })).toEqual({ amount: "From ₦1,500,000", unit: "per month" });
    expect(formatPrice({ mode: "from", ngn: null, usd: 40, unit: "hour", note: "" })).toEqual({ amount: "From $40", unit: "per hour" });
    expect(formatPrice({ mode: "quote", ngn: null, usd: null, unit: "project", note: "" }, "Ask for a price")).toEqual({ amount: "Ask for a price", unit: "" });
  });

  it("hides anything malformed rather than showing a wrong price", () => {
    expect(parsePrice(null)).toBeNull();
    expect(parsePrice({ mode: "hidden" })).toBeNull();
    expect(parsePrice({ mode: "from", ngn: null, usd: null })).toBeNull();
    expect(parsePrice({ mode: "from", ngn: -5, usd: 1.5 })).toBeNull();
    expect(parsePrice({ mode: "from", ngn: "500000" })).toBeNull();
    expect(parsePrice({ mode: "from", usd: 90, unit: "year", note: "  starter  " })).toEqual({ mode: "from", ngn: null, usd: 90, unit: "project", note: "starter" });
    expect(parsePrice({ mode: "quote", ngn: 5 })).toEqual({ mode: "quote", ngn: null, usd: null, unit: "project", note: "" });
  });
});

describe("testimonials (R10)", () => {
  it("drops entries without a quote or a name, unsafe links and bad slugs", () => {
    const parsed = parseTestimonials([
      { ...ADA, author_url: "javascript:alert(1)", project: "../x", relationship: "boss" },
      { ...ADA, quote: "  " },
      { ...ADA, author_name: "" },
      "nonsense",
    ]);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ author_url: "", project: null, relationship: "other" });
    expect(parseTestimonials({})).toEqual([]);
    expect(authorLine(ADA)).toBe("CTO, Acme");
    expect(authorLine({ ...ADA, author_role: "" })).toBe("Acme");
  });

  it("a card shows the quote, the linked name, the role and year, and initials without a photo", () => {
    render(<TestimonialCard item={ADA} />);
    const figure = screen.getByRole("figure");
    expect(within(figure).getByText("Clear, calm and fast.")).toBeInTheDocument();
    expect(within(figure).getByRole("link", { name: "Ada Obi" })).toHaveAttribute("rel", "noopener noreferrer nofollow");
    expect(within(figure).getByText("CTO, Acme · 2025")).toBeInTheDocument();
    expect(figure.querySelector(".is-initials")?.textContent).toBe("AO");
  });

  it("a section renders nothing without testimonials", () => {
    const { container } = render(<TestimonialSection id="t" title="What clients say" items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("the home block follows the layout and its limit", () => {
    const layout = parseLayout([{ kind: "testimonials", title: "What people say", intro: "", limit: 1 }]);
    const data = { name: "Fixture author", headline: "", bio: "", portrait: null, projects: [], articles: [], photos: [], initiatives: [],
      programmes: [], milestones: [], philosophy: null, enquiry_url: "", brand_statement: [], highlights: [], closing_invitation: "",
      story_excerpt: "", pillars: [], layout, services: [], skill_groups: [], credentials: [], gallery: [],
      testimonials: [ADA, { ...ADA, slug: "bo", author_name: "Bo" }], stats: [] } satisfies Homepage;
    const { rerender } = render(<HomepageContent data={data} />);
    expect(screen.getByRole("heading", { level: 2, name: "What people say" })).toBeInTheDocument();
    expect(screen.getAllByRole("figure")).toHaveLength(1);
    rerender(<HomepageContent data={{ ...data, layout: LAUNCH_LAYOUT }} />);
    expect(screen.queryAllByRole("figure")).toHaveLength(0); // the launch layout has no testimonials block
  });
});

describe("features and Studio wiring (R10)", () => {
  it("every feature is off unless the backend says true", () => {
    expect(parseFeatures(undefined)).toEqual({ testimonials: false, service_pricing: false, links_page: false, faq: false, awards: false, languages: false, speaking_page: false, library: false });
    expect(parseFeatures({ testimonials: "yes", links_page: true })).toEqual({ testimonials: false, service_pricing: false, links_page: true, faq: false, awards: false, languages: false, speaking_page: false, library: false });
  });

  it("the Studio proxy reaches only the new resources", () => {
    expect(collectionPath("site-features")).toBe("/api/v1/admin/site-features");
    expect(collectionPath("editorial-testimonials")).toBe("/api/v1/admin/editorial/testimonials");
    expect(detailPath("editorial-links", "4")).toBe("/api/v1/admin/editorial/links/4");
    expect(detailPath("site-features", "4")).toBeNull();
  });

  it("a switch expires every page; testimonials and links expire the editorial pages", () => {
    expect(tagsForWrite("/api/v1/admin/site-features")).toEqual([PUBLIC_TAGS.all]);
    expect(tagsForWrite("/api/v1/admin/editorial/testimonials/3")).toEqual([PUBLIC_TAGS.editorial]);
    expect(tagsForWrite("/api/v1/admin/editorial/links")).toEqual([PUBLIC_TAGS.editorial]);
  });
});
