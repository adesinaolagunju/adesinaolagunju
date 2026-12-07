import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HomepageContent } from "@/components/public/homepage";
import type { Homepage } from "@/lib/public-home";

vi.mock("next/image", () => ({ default: () => null }));

const empty: Homepage = {
  name: "Fixture author", headline: "", bio: "", portrait: null, projects: [], articles: [], photos: [], initiatives: [],
  programmes: [], milestones: [], philosophy: null, enquiry_url: "", brand_statement: [], highlights: [], closing_invitation: "", story_excerpt: "", pillars: [],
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
});
