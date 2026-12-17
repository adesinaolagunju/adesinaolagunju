import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HomepageContent } from "@/components/public/homepage";
import { LAUNCH_LAYOUT, type Homepage } from "@/lib/public-home";

vi.mock("next/image", () => ({ default: () => null }));

const empty: Homepage = {
  name: "Fixture author", headline: "", bio: "", portrait: null, projects: [], articles: [], photos: [], initiatives: [],
  programmes: [], milestones: [], philosophy: null, enquiry_url: "", brand_statement: [], highlights: [], closing_invitation: "", story_excerpt: "", pillars: [],
  layout: LAUNCH_LAYOUT, services: [], skill_groups: [], credentials: [], gallery: [], testimonials: [], stats: [],
};

describe("home sections hide when their data is empty", () => {
  it("renders only the hero and the closing band when nothing else is set", () => {
    render(<HomepageContent data={empty} />);
    expect(screen.getByRole("heading", { level: 1, name: "Fixture author" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Highlights" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "What guides the work" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Selected work" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "The journey so far" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Latest insights" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Teaching and initiatives" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Have a project or an idea to discuss?" })).toBeInTheDocument();
  });

  it("shows the sections in order when data is present", () => {
    render(<HomepageContent data={{ ...empty, highlights: ["Built things"], pillars: [{ title: "Craft", body: "Careful." }],
      articles: [{ title: "An essay", slug: "essay", description: "", image: null, published_at: "2026-03-12T00:00:00Z", reading_time: 8 }] }} />);
    const headings = screen.getAllByRole("heading").map((node) => node.textContent);
    expect(headings.indexOf("What guides the work")).toBeLessThan(headings.indexOf("Latest insights"));
    expect(screen.getByText("12 March 2026, 8 min read")).toBeInTheDocument();
  });

  it("follows the saved layout: order, titles, intros, counts and the R5 blocks (R5)", () => {
    render(<HomepageContent data={{ ...empty,
      layout: [
        { kind: "services", title: "Work with me", intro: "Three ways I help.", limit: 3 },
        { kind: "certifications", title: "Verified learning", intro: "", limit: 6 },
        { kind: "skills", title: "Tools", intro: "", limit: 8 },
        { kind: "insights", title: "Writing", intro: "", limit: 1, source: "latest" },
      ],
      services: [{ title: "Web apps", slug: "web-apps", description: "I build.", available: true }],
      credentials: [{ title: "Backend", slug: "backend", issuer: "ALX", year: 2024, verified: true, image: null }],
      skill_groups: [{ name: "Backend", skills: ["Django", "Python"] }],
      articles: [
        { title: "First", slug: "first", description: "", image: null, published_at: null, reading_time: 1 },
        { title: "Second", slug: "second", description: "", image: null, published_at: null, reading_time: 1 },
      ],
      pillars: [{ title: "Craft", body: "" }],
    }} />);
    const headings = screen.getAllByRole("heading", { level: 2 }).map((node) => node.textContent);
    expect(headings).toEqual(["Work with me", "Verified learning", "Tools", "Writing"]);
    expect(screen.getByText("Three ways I help.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Web apps" })).toHaveAttribute("href", "/services#service-web-apps");
    expect(screen.getByText("ALX · 2024")).toBeInTheDocument();
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.getByText("Django")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "First" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Second" })).toBeNull(); // count 1
    // Blocks not in the layout are not shown, even with data (pillars), and no closing band when it is off.
    expect(screen.queryByRole("heading", { name: "What guides the work" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Have a project or an idea to discuss?" })).toBeNull();
  });
});
