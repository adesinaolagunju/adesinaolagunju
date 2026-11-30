import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NewsletterForm, NewsletterTokenAction } from "@/components/public/newsletter";

describe("NewsletterForm", () => {
  it("gates the form on a privacy URL", () => {
    render(<NewsletterForm privacyUrl="" />);
    expect(screen.getByRole("status")).toHaveTextContent("not currently available");
    expect(screen.queryByRole("button", { name: "Subscribe" })).toBeNull();
  });

  it("submits consent with the email and reports the generic confirmation", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<NewsletterForm privacyUrl="https://example.test/privacy" />);

    await user.type(screen.getByLabelText(/Email address/), "fixture@example.test");
    await user.click(screen.getByLabelText(/I agree/));
    await user.click(screen.getByRole("button", { name: "Subscribe" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("If eligible"));
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/newsletter/subscribe");
    expect(JSON.parse(options.body)).toEqual({ email: "fixture@example.test", consent: true });
  });
});

describe("NewsletterTokenAction", () => {
  it("does not call the API when the URL has no token", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<NewsletterTokenAction action="confirm" />);
    await user.click(screen.getByRole("button", { name: "Confirm subscription" }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});
