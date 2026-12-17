import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ContactForm, enquiryFromQuery } from "@/components/public/contact-form";

const query = vi.hoisted(() => ({ value: "" }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query.value) }));

describe("ContactForm", () => {
  beforeEach(() => {
    query.value = "";
    vi.stubGlobal("crypto", { randomUUID: () => "fixture-submission-key" });
  });

  it("preselects the enquiry type named in ?type= and falls back to other", async () => {
    query.value = "type=mobile_app";
    const { unmount } = render(<ContactForm />);
    expect(screen.getByLabelText("Enquiry type")).toHaveValue("mobile_app");
    unmount();
    expect(enquiryFromQuery("unknown")).toBe("other");
    query.value = "type=<script>";
    render(<ContactForm />);
    expect(screen.getByLabelText("Enquiry type")).toHaveValue("other");
  });

  it("lists the owner's enquiry types, including new ones, and preselects a new type from ?type=", () => {
    query.value = "type=consulting";
    const types = [{ value: "consulting", label: "Consulting" }, { value: "job", label: "Job" }, { value: "other", label: "Other" }];
    render(<ContactForm types={types} />);
    const select = screen.getByLabelText("Enquiry type");
    expect(select).toHaveValue("consulting");
    expect([...select.querySelectorAll("option")].map((option) => option.textContent)).toEqual(["Consulting", "Job", "Other"]);
    expect(enquiryFromQuery("mobile_app", types)).toBe("other");
  });

  it("falls back to the built-in types when the site sends none", () => {
    render(<ContactForm types={[]} />);
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toContain("Web project");
  });

  it("submits a keyed JSON payload and shows the accepted state", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ accepted: true }, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<ContactForm />);

    await user.type(screen.getByLabelText("Name"), "Fixture sender");
    await user.type(screen.getByLabelText("Email"), "fixture@example.test");
    await user.type(screen.getByLabelText("Subject"), "Fixture subject");
    await user.type(screen.getByLabelText("Message"), "This is an isolated fixture message.");
    await user.click(screen.getByLabelText(/I consent/));
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Message sent. I'll reply to"));
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/contact");
    expect(options.method).toBe("POST");
    const payload = JSON.parse(options.body);
    expect(payload).toMatchObject({
      submission_key: "fixture-submission-key", name: "Fixture sender",
      email: "fixture@example.test", subject: "Fixture subject", consent: true, website: "",
    });
  });

  it("shows a server rejection without exposing provider details", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ error: "Request rejected." }, { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<ContactForm />);

    await user.type(screen.getByLabelText("Name"), "Fixture sender");
    await user.type(screen.getByLabelText("Email"), "fixture@example.test");
    await user.type(screen.getByLabelText("Subject"), "Fixture subject");
    await user.type(screen.getByLabelText("Message"), "This is an isolated fixture message.");
    await user.click(screen.getByLabelText(/I consent/));
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Request rejected."));
  });
});
