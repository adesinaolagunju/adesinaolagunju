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
  await expect(form.getByRole("status")).toContainText("Thank you");

  const state = await (await request.get("http://127.0.0.1:14201/__e2e/state")).json();
  expect(state.submissions.some((item: { subject?: string }) => item.subject === "E2E contact subject")).toBe(true);
});

test("newsletter subscription is available only with the isolated configuration", async ({ page, request }) => {
  await page.goto("/newsletter");
  const subscribe = page.getByRole("region", { name: "Subscribe" });
  await expect(subscribe).toBeVisible();
  await subscribe.getByRole("textbox", { name: "Email address" }).fill("subscriber@example.test");
  await subscribe.getByRole("checkbox", { name: /I agree/ }).check();
  await subscribe.getByRole("button", { name: "Subscribe" }).click();
  await expect(subscribe.getByRole("status")).toContainText("If eligible");

  const state = await (await request.get("http://127.0.0.1:14201/__e2e/state")).json();
  expect(state.newsletter.some((item: { action?: string }) => item.action === "subscribe")).toBe(true);
});
