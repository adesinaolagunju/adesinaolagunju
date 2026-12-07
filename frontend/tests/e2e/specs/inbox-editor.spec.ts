import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Inbox: open marks read (the badge drops), retry a failed notification, reply by email, archive and restore, mark unread. */
test("read, retry, reply, archive and restore an enquiry; the badge follows", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/inbox");
  await expect(page.getByLabel("1 unread").first()).toBeVisible();

  await page.getByRole("button", { name: /Project enquiry/ }).click();
  await expect(page.getByLabel("1 unread")).toHaveCount(0);
  await expect(page.getByText("Notification: failed")).toBeVisible();
  await expect(page.getByRole("link", { name: "Reply by email" })).toHaveAttribute("href", /^mailto:ada@example\.com\?subject=Re%3A%20Project%20enquiry$/);

  await page.getByRole("button", { name: "Retry notification" }).click();
  await expect(page.getByText("Notification: sent")).toBeVisible();

  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await page.getByRole("button", { name: "Archived", exact: true }).click();
  await expect(page.getByRole("button", { name: /Project enquiry/ })).toBeVisible();
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.getByRole("button", { name: /Role question/ }).click();
  await page.getByRole("button", { name: "Mark unread", exact: true }).click();
  await expect(page.getByLabel("1 unread").first()).toBeVisible();
});
