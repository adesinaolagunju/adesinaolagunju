/* eslint-disable @next/next/no-img-element -- plain images stand in for next/image in these unit tests */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => <a href={href} {...props}>{children}</a>,
}));

import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Badge, Chip } from "@/components/ui/badge";
import { Card, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Switch } from "@/components/ui/field";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Tabs } from "@/components/ui/tabs";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { Section } from "@/components/ui/layout";
import { DeviceFrame } from "@/components/ui/device-frame";
import { Lightbox } from "@/components/ui/lightbox";
import { Carousel } from "@/components/ui/carousel";
import { CommandPalette } from "@/components/ui/command-palette";
import { ThemeRoot } from "@/components/ui/portal";

beforeAll(() => {
  // jsdom lacks these browser APIs, which cmdk and Radix call.
  Element.prototype.scrollIntoView ??= function scrollIntoView() {};
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});

describe("Button and IconButton (R3)", () => {
  it("renders a typed button with its variant, and a busy state that disables it", () => {
    const { rerender } = render(<Button variant="outline">Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveAttribute("data-variant", "outline");
    rerender(<Button loading loadingText="Saving…">Save</Button>);
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Saving…" })).toHaveAttribute("aria-busy", "true");
  });

  it("styles a link as a button with asChild", () => {
    render(<Button asChild variant="highlight"><a href="/contact">Contact</a></Button>);
    const link = screen.getByRole("link", { name: "Contact" });
    expect(link).toHaveClass("ui-button");
    expect(link).toHaveAttribute("data-variant", "highlight");
  });

  it("names an icon-only button by its required label and hides the icon", () => {
    render(<IconButton label="Switch to dark mode" icon={<svg data-testid="icon" />} tooltip={false} />);
    const button = screen.getByRole("button", { name: "Switch to dark mode" });
    expect(within(button).getByTestId("icon").parentElement).toHaveAttribute("aria-hidden", "true");
  });
});

describe("Badge, Chip, Card (R3)", () => {
  it("carries the tone as data and a removable chip names its remove button", async () => {
    const onRemove = vi.fn();
    render(<><Badge tone="success">Verified</Badge><Chip onRemove={onRemove}>Django</Chip></>);
    expect(screen.getByText("Verified")).toHaveAttribute("data-tone", "success");
    await userEvent.click(screen.getByRole("button", { name: "Remove Django" }));
    expect(onRemove).toHaveBeenCalled();
  });

  it("makes a card interactive through its one title link", () => {
    render(<Card as="article" interactive><CardTitle href="/work/x">Project X</CardTitle></Card>);
    expect(screen.getByRole("article")).toHaveAttribute("data-interactive");
    expect(screen.getByRole("link", { name: "Project X" })).toHaveAttribute("href", "/work/x");
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
});

describe("Field (R3)", () => {
  it("links the label, hint, error and counter to the control and says 'required' in text", () => {
    render(<Field label="Message" hint="A few lines." error="Write a message." required count={12} max={10}><Input /></Field>);
    const input = screen.getByRole("textbox", { name: /Message/ });
    expect(screen.getByText("(required)")).toBeInTheDocument();
    expect(input).toBeRequired();
    expect(input).toHaveAttribute("aria-invalid", "true");
    const described = input.getAttribute("aria-describedby")!.split(" ").map((id) => document.getElementById(id)?.textContent);
    expect(described).toEqual(["A few lines.", "Write a message.", "12 / 10 characters"]);
    expect(screen.getByRole("alert")).toHaveTextContent("Write a message.");
  });

  it("labels a select and a switch", async () => {
    const onChange = vi.fn();
    render(<><Field label="Year"><Select><option>2026</option></Select></Field><Switch label="Show prices" checked={false} onCheckedChange={onChange} /></>);
    expect(screen.getByRole("combobox", { name: "Year" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("switch", { name: "Show prices" }));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe("Dialog (R3)", () => {
  function Example() {
    const [open, setOpen] = useState(false);
    return <><button type="button" onClick={() => setOpen(true)}>Open</button>
      <Dialog open={open} onOpenChange={setOpen}><DialogContent title="Delete photo" description="This cannot be undone.">
        <button type="button">Confirm</button></DialogContent></Dialog></>;
  }

  it("is named by its title, closes on Escape and returns focus to the opener", async () => {
    const user = userEvent.setup();
    render(<Example />);
    const opener = screen.getByRole("button", { name: "Open" });
    await user.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Delete photo" });
    expect(dialog).toHaveAccessibleDescription("This cannot be undone.");
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("renders inside the themed wrapper when opened on the public site", async () => {
    render(<ThemeRoot><Example /></ThemeRoot>);
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByRole("dialog").closest(".site-theme")).not.toBeNull();
  });
});

describe("Tabs, Callout, EmptyState, Section, DeviceFrame (R3)", () => {
  it("switches tab panels with the arrow keys", async () => {
    const user = userEvent.setup();
    render(<Tabs label="Views" items={[{ value: "a", label: "Light", content: "Light panel" }, { value: "b", label: "Dark", content: "Dark panel" }]} />);
    expect(screen.getByRole("tablist", { name: "Views" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Light" }));
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Dark" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Dark panel");
  });

  it("announces only live callouts, as an alert for errors", () => {
    render(<><Callout title="Note">Static</Callout><Callout tone="danger" live>Failed</Callout></>);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent("Failed");
  });

  it("labels a section by its title and shows an empty state's action", () => {
    render(<Section id="work" eyebrow="Selected" title="Work"><EmptyState title="Nothing yet" action={<a href="/admin">Add</a>} /></Section>);
    expect(screen.getByRole("region", { name: "Work" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Add" })).toBeInTheDocument();
  });

  it("draws the device frame as decoration around the screenshot", () => {
    render(<DeviceFrame address="example.com" caption="Home page"><img src="/x.png" alt="Home page screenshot" /></DeviceFrame>);
    expect(screen.getByRole("figure")).toHaveTextContent("Home page");
    expect(screen.getByText("example.com").closest("[aria-hidden]")).not.toBeNull();
    expect(screen.getByRole("img", { name: "Home page screenshot" })).toBeInTheDocument();
  });
});

describe("Lightbox (R3)", () => {
  const items = ["One", "Two", "Three"];
  function Example() {
    const [index, setIndex] = useState(0);
    const [open, setOpen] = useState(false);
    return <><button type="button" onClick={() => setOpen(true)}>Open photo</button>
      <Lightbox items={items} index={index} onIndexChange={setIndex} open={open} onOpenChange={setOpen}
        renderMedia={(item) => <img src="/x.png" alt={`Photo ${item}`} />} renderDetails={(item) => <h2>{item}</h2>} /></>;
  }

  it("renders nothing until opened, focuses Close, moves with buttons and arrow keys, and wraps", async () => {
    const user = userEvent.setup();
    render(<Example />);
    expect(screen.queryByRole("dialog")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Open photo" }));
    const dialog = screen.getByRole("dialog", { name: "Image lightbox" });
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus());
    expect(within(dialog).getByText("1 of 3")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Next" }));
    expect(within(dialog).getByRole("img", { name: "Photo Two" })).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    expect(within(dialog).getByText("3 of 3")).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: "Home" });
    expect(within(dialog).getByRole("heading", { name: "One" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(screen.getByRole("button", { name: "Open photo" })).toHaveFocus());
  });
});

describe("Carousel (R3)", () => {
  it("announces a labelled carousel with numbered slides and no autoplay", () => {
    render(<Carousel label="Testimonials"><p>A</p><p>B</p><p>C</p></Carousel>);
    const carousel = screen.getByRole("region", { name: "Testimonials" });
    expect(carousel).toHaveAttribute("aria-roledescription", "carousel");
    const slides = within(carousel).getAllByRole("group").filter((element) => element.getAttribute("aria-roledescription") === "slide");
    expect(slides.map((slide) => slide.getAttribute("aria-label"))).toEqual(["1 of 3", "2 of 3", "3 of 3"]);
  });
});

describe("CommandPalette (R3)", () => {
  it("is named, labels its input, and goes to the chosen entry with Enter", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    function Example() {
      const [query, setQuery] = useState("");
      return <CommandPalette open onOpenChange={onOpenChange} title="Search the site" inputLabel="Search terms" query={query} onQueryChange={setQuery}
        groups={[{ heading: "Go to", items: [{ id: "about", label: "About", href: "/about" }, { id: "work", label: "Work", href: "/work" }] }]} />;
    }
    render(<Example />);
    expect(screen.getByRole("dialog", { name: "Search the site" })).toBeInTheDocument();
    const input = screen.getByLabelText("Search terms");
    await user.type(input, "wor");
    expect(screen.queryByRole("option", { name: "About" })).toBeNull();
    await user.keyboard("{Enter}");
    expect(push).toHaveBeenCalledWith("/work");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
