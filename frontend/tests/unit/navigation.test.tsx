import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NavigationKey } from "@/lib/public-site";

vi.mock("next/navigation", () => ({ usePathname: () => "/insights" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) =>
    <a href={href} {...props}>{children}</a>,
}));

import { Navigation } from "@/components/public/navigation";

const items: { key: NavigationKey; label: string; href: string }[] = [
  { key: "about", label: "About", href: "/about" },
  { key: "insights", label: "Insights", href: "/insights" },
  { key: "contact", label: "Contact", href: "/contact" },
];

describe("Navigation", () => {
  it("marks only the active route for assistive technology", () => {
    render(<Navigation items={items} />);
    const current = screen.getAllByRole("link", { name: "Insights" });
    expect(current).toHaveLength(2);
    for (const link of current) expect(link).toHaveAttribute("aria-current", "page");
    for (const link of screen.getAllByRole("link", { name: "About" })) {
      expect(link).not.toHaveAttribute("aria-current");
    }
  });

  it("closes the mobile menu on Escape and returns focus to the summary", async () => {
    const user = userEvent.setup();
    const { container } = render(<Navigation items={items} />);
    const details = container.querySelector<HTMLDetailsElement>("details.public-mobile-nav")!;
    const summary = details.querySelector("summary")!;
    await user.click(summary);
    expect(details.open).toBe(true);
    fireEvent.keyDown(details, { key: "Escape" });
    expect(details.open).toBe(false);
    expect(summary).toHaveFocus();
    await waitFor(() => expect(summary).toHaveAccessibleName("Menu, open navigation"));
  });

  it("renders nothing when navigation is unconfigured", () => {
    const { container } = render(<Navigation items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
