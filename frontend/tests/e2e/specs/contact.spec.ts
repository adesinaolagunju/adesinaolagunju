import { expect, test } from "@playwright/test";

test("public contact submissions reach the isolated fixture backend", async ({ page, request }) => {
  await page.goto("/contact");
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Send message" }) });
  await form.getByRole("textbox", { name: "Name" }).fill("Fixture sender");
  await form.getByRole("textbox", { name: "Email", exact: true }).fill("sender@example.test");
  await form.getByRole("textbox", { name: "Subject" }).fill("E2E contact subject");
  await form.getByRole("textbox", { name: "Message" }).fill("This message is generated only for the isolated fixture backend.");
  await form.getByRole("checkbox", { name: /I consent/ }).check();
  await form.getByRole("button", { name: "Send message" }).click();
  await expect(form.getByRole("status")).toContainText("Message sent. I'll reply to");

  const state = await (await request.get("http://127.0.0.1:14201/__e2e/state")).json();
  expect(state.submissions.some((item: { subject?: string }) => item.subject === "E2E contact subject")).toBe(true);
});
