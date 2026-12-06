import { test } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { signIn } from "../helpers/studio";

/**
 * Writes the four phase 6a screenshots into report/70-current-state-audit/assets/phase-6a/.
 * Runs only with CAPTURE_6A=1 (it changes fixture content for the empty Needs attention state).
 */
const out = path.resolve(__dirname, "..", "..", "..", "..", "report", "70-current-state-audit", "assets", "phase-6a");

test.skip(process.env.CAPTURE_6A !== "1", "screenshots are captured on request (CAPTURE_6A=1)");
test.setTimeout(180_000);

test("capture the four screens", async ({ page, request }) => {
  mkdirSync(out, { recursive: true });
  await signIn(page);
  await page.goto("/admin/dashboard");
  await page.screenshot({ path: path.join(out, "01-dashboard.png"), fullPage: true });
  await page.goto("/admin/profile");
  await page.screenshot({ path: path.join(out, "02-profile.png"), fullPage: true });
  await page.goto("/admin/media");
  await page.screenshot({ path: path.join(out, "03-media.png"), fullPage: true });
  // Empty Needs attention: give the fixture article a cover, excerpt and meta description.
  const headers = { Authorization: "Bearer fixture-access" };
  const article = await (await request.get("http://127.0.0.1:14201/api/v1/admin/writing/articles/1", { headers })).json();
  const saved = await request.patch("http://127.0.0.1:14201/api/v1/admin/writing/articles/1", {
    headers,
    data: { expected_revision: article.revision, cover: 1, meta_description: "Meta text." },
  });
  if (!saved.ok()) throw new Error(`Fixture article update failed (${saved.status()}).`);
  await page.goto("/admin/dashboard");
  await page.screenshot({ path: path.join(out, "04-needs-attention-empty.png"), fullPage: true });
});
