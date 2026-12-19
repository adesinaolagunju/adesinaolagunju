import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NavLink } from "@/lib/site-chrome";

vi.mock("next/navigation", () => ({ usePathname: () => "/insights" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) =>
    <a href={href} {...props}>{children}</a>,
}));

import { Navigation } from "@/components/public/navigation";

const link = (key: string, label: string, href: string, extra: Partial<NavLink> = {}): NavLink =>
  ({ key, label, href, external: !href.startsWith("/"), new_tab: false, ...extra });
const items: NavLink[] = [link("about", "About", "/about"), link("insights", "Insights", "/insights"), link("contact", "Contact", "/contact")];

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
    // R3: the Radix sheet returns focus right after it unmounts (next task), so wait for it.
    await waitFor(() => expect(menu).toHaveFocus());
  });

  it("renders nothing when navigation is unconfigured", () => {
    const { container } = render(<Navigation items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("puts overflow links behind More and closes the panel on Escape (R4)", async () => {
    const user = userEvent.setup();
    render(<Navigation items={items} more={[link("gallery", "Gallery", "/gallery"), link("custom", "Newsletter", "https://example.org/n", { new_tab: true })]} />);
    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    const more = within(nav).getByRole("button", { name: "More" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    await user.click(more);
    expect(more).toHaveAttribute("aria-expanded", "true");
    expect(within(nav).getByRole("link", { name: "Gallery" })).toHaveAttribute("href", "/gallery");
    const external = within(nav).getByRole("link", { name: "Newsletter (opens in a new tab)" });
    expect(external).toHaveAttribute("target", "_blank");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(within(nav).queryByRole("link", { name: "Gallery" })).toBeNull();
    expect(more).toHaveFocus();
  });

  it("shows the extras (header button, social icons) inside the mobile sheet", async () => {
    const user = userEvent.setup();
    render(<Navigation items={items} sheetExtras={<a href="/contact">Talk to me</a>} />);
    await user.click(screen.getByRole("button", { name: "Menu" }));
    expect(within(screen.getByRole("dialog", { name: "Site menu" })).getByRole("link", { name: "Talk to me" })).toBeTruthy();
  });

  it("has a visible Close menu button inside the sheet that returns focus to Menu", async () => {
    const user = userEvent.setup();
    render(<Navigation items={items} />);
    const menu = screen.getByRole("button", { name: "Menu" });
    await user.click(menu);
    await user.click(within(screen.getByRole("dialog", { name: "Site menu" })).getByRole("button", { name: "Close menu" }));
    expect(screen.queryByRole("dialog", { name: "Site menu" })).toBeNull();
    expect(menu).toHaveFocus();
  });
});
