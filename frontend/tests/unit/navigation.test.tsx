import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
    const insights = screen.getByRole("link", { name: "Insights" });
    expect(insights).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "About" })).not.toHaveAttribute("aria-current");
  });

  it("opens the menu sheet, closes it on Escape and returns focus to the Menu button", async () => {
    const user = userEvent.setup();
    render(<Navigation items={items} />);
    const menu = screen.getByRole("button", { name: "Menu" });
    await user.click(menu);
    const dialog = screen.getByRole("dialog", { name: "Site menu" });
    expect(dialog).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByRole("link", { name: "About" })).toHaveFocus());
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Site menu" })).toBeNull();
    expect(menu).toHaveFocus();
  });

  it("renders nothing when navigation is unconfigured", () => {
    const { container } = render(<Navigation items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
