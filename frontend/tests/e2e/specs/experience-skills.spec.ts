import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Experience, Skills tab: add two groups inline, add a skill to the first, move it to the second with its button. */
test("add skill groups inline and move a skill between them with buttons", async ({ page, request }) => {
  await signIn(page);
  const suffix = Date.now().toString(36);
  const groupA = `Group A ${suffix}`;
  const groupB = `Group B ${suffix}`;
  const skill = `Skill ${suffix}`;

  await page.goto("/admin/experience?tab=skills");
  await page.getByLabel("New group name").fill(groupA);
  await page.getByRole("button", { name: "Add group" }).click();
  await expect(page.getByRole("heading", { name: groupA, level: 3 })).toBeVisible();
  await page.getByLabel("New group name").fill(groupB);
  await page.getByRole("button", { name: "Add group" }).click();
  await expect(page.getByRole("heading", { name: groupB, level: 3 })).toBeVisible();

  await page.getByLabel(`Add a skill to ${groupA}`).fill(skill);
  await page.getByRole("button", { name: "Add skill" }).first().click();
  await expect(page.getByText(skill, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: `Move ${skill} to ${groupB}` }).click();
  await expect(page.getByRole("button", { name: `Move ${skill} to ${groupA}` })).toBeVisible();

  const state = (await (await request.get("http://127.0.0.1:14201/__e2e/state")).json()) as {
    career: { skills: { name: string; group: number }[]; "skill-groups": { id: number; name: string }[] };
  };
  const moved = state.career.skills.find((item) => item.name === skill);
  const target = state.career["skill-groups"].find((item) => item.name === groupB);
  expect(moved?.group).toBe(target?.id);
});
