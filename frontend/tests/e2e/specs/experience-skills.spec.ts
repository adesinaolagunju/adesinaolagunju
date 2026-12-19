import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Experience, Skills tab: add two groups inline, add a skill to the first, move it to the second from its Edit popup. */
test("add skill groups inline and move a skill between them from its Edit popup", async ({ page, request }) => {
  await signIn(page);
  const suffix = Date.now().toString(36);
  const groupA = `Group A ${suffix}`;
  const groupB = `Group B ${suffix}`;
  const skill = `Skill ${suffix}`;

  await page.goto("/admin/experience?tab=skills");
  // Phase R9: the board is the default; this test covers the A–Z list (the board has its own spec).
  await page.getByRole("button", { name: "List" }).click();
  await page.getByLabel("New group name").fill(groupA);
  await page.getByRole("button", { name: "Add group" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`^${groupA}`), level: 3 })).toBeVisible();
  await page.getByLabel("New group name").fill(groupB);
  await page.getByRole("button", { name: "Add group" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(`^${groupB}`), level: 3 })).toBeVisible();

  await page.getByLabel(`Add a skill to ${groupA}`).fill(skill);
  // The Add skill button of that group (other groups have their own).
  await page.locator("form").filter({ has: page.getByLabel(`Add a skill to ${groupA}`) }).getByRole("button", { name: "Add skill" }).click();
  await expect(page.getByText(skill, { exact: true })).toBeVisible();

  // Moving is done from the skill's Edit popup.
  await page.getByRole("button", { name: `Edit skill ${skill}` }).click();
  const dialog = page.getByRole("dialog", { name: "Edit skill" });
  await dialog.getByLabel("Group").selectOption({ label: groupB });
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog", { name: "Edit skill" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: new RegExp(`^${groupB}`), level: 3 })).toBeVisible();

  const state = (await (await request.get("http://127.0.0.1:14201/__e2e/state")).json()) as {
    career: { skills: { name: string; group: number }[]; "skill-groups": { id: number; name: string }[] };
  };
  const moved = state.career.skills.find((item) => item.name === skill);
  const target = state.career["skill-groups"].find((item) => item.name === groupB);
  expect(moved?.group).toBe(target?.id);
});
