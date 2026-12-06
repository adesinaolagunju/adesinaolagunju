import { expect, test } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

type Project = { id: number; revision: number; slug: string; title: string };

test("a published case study edit is reflected on its public detail page", async ({ page, request }) => {
  await signIn(page);
  const suffix = Date.now().toString(36);
  const slug = `e2e-project-${suffix}`;
  const title = `E2E project ${suffix}`;
  const created = await studioFetch<Project>(page, "/api/studio/portfolio-projects", "POST", {
    profile: 1, title, slug, category: "Platform", summary: "Isolated fixture summary.",
    role: "Engineer", technologies: [1], status: "published",
  });
  expect(created.status).toBe(201);
  const project = created.data as Project;

  await page.goto("/admin/profiles/1/portfolio");
  await expect(page).toHaveURL(/\/admin\/work$/);
  await expect(page.getByRole("heading", { name: "Portfolio case studies" })).toBeVisible();
  // exact: the "Delete permanently: <title>" button also contains the title
  await page.getByRole("button", { name: title, exact: true }).click();
  // Selecting another case study asks before discarding edits (the Studio dialog, not a browser prompt).
  const discard = page.getByRole("dialog").getByRole("button", { name: "Discard", exact: true });
  if (await discard.isVisible({ timeout: 1_000 }).catch(() => false)) await discard.click();
  const editedTitle = `${title} edited`;
  await page.getByLabel("Title").fill(editedTitle);
  await page.getByRole("button", { name: "Save case study" }).click();
  await expect(page.getByText(/^Saved\./)).toBeVisible();
  const state = await (await request.get("http://127.0.0.1:14201/__e2e/state")).json();
  expect(state.projects.find((item: { id: number }) => item.id === project.id)?.title).toBe(editedTitle);

  await page.goto(`/work/${slug}`);
  await expect(page.getByRole("heading", { name: editedTitle })).toBeVisible();
  await expect(page.getByText("PRIVATE FIXTURE NOTE")).toHaveCount(0);
  expect(project.revision).toBeGreaterThan(0);
});
