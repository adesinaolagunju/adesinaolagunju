import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Services: relate a case study and set the enquiry type; /services links the case study, and the enquiry button preselects the type. */
test("a related case study shows on /services and Discuss your project preselects the enquiry type", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/services");
  await page.getByRole("link", { name: "Fixture service", exact: true }).click();
  await page.getByLabel("Related case studies").selectOption({ label: "Fixture project" });
  await page.getByLabel(/^Enquiry type/).selectOption("web_project");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByText("Saved.", { exact: true }).first()).toBeVisible();

  await page.goto("/services");
  await expect(page.getByRole("link", { name: "Fixture project", exact: true })).toHaveAttribute("href", "/work/fixture-project");
  await page.getByRole("link", { name: "Discuss your project" }).first().click();
  await expect(page).toHaveURL(/type=web_project/);
  await expect(page.getByLabel("Enquiry type")).toHaveValue("web_project");
});
