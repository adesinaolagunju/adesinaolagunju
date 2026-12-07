import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ContactDisplay } from "@/components/admin/contact/contact-display";
import { studioRequest } from "@/lib/studio-client";

vi.mock("@/lib/studio-client", () => {
  class StudioErrorStub extends Error {
    constructor(public status: number, message: string, public fields?: Record<string, string[]>) { super(message); }
  }
  return { studioRequest: vi.fn(), StudioError: StudioErrorStub };
});
vi.mock("@/components/admin/studio-shell", () => ({ useStudioToast: () => () => {} }));

const request = vi.mocked(studioRequest);
const settings = { exists: true, revision: 3, show_social_links: true, show_resume: true, contact_email: "", show_contact_email: false,
  whatsapp_number: "", show_whatsapp: false, location: "", show_location: false };

describe("ContactDisplay", () => {
  beforeEach(() => { request.mockReset(); request.mockResolvedValue(settings as never); });

  it("has no status or publish-time fields", async () => {
    render(<ContactDisplay profileId="1" />);
    await screen.findByLabelText(/Public email/);
    expect(screen.queryByLabelText(/status/i)).toBeNull();
    expect(screen.queryByLabelText(/publish/i)).toBeNull();
    expect(screen.queryByText(/publish time|publish at|schedule/i)).toBeNull();
  });

  it("labels the résumé switch and saves it with the expected revision", async () => {
    render(<ContactDisplay profileId="1" />);
    const download = await screen.findByRole("switch", { name: /Show download link/ });
    expect(download).toBeChecked();
    await userEvent.click(download);
    await userEvent.click(screen.getByRole("button", { name: "Save contact and display" }));
    await waitFor(() => expect(request).toHaveBeenCalledWith("/api/studio/profiles/1?operation=settings", "POST",
      expect.objectContaining({ expected_revision: 3, show_resume: false })));
  });
});
