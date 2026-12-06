import { expect, test } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { signIn } from "../helpers/studio";

/** Writes the phase 6b screenshots into report/70-current-state-audit/assets/phase-6b/. Runs with CAPTURE_6B=1. */
const out = path.resolve(__dirname, "..", "..", "..", "..", "report", "70-current-state-audit", "assets", "phase-6b");

test.skip(process.env.CAPTURE_6B !== "1", "screenshots are captured on request (CAPTURE_6B=1)");
test.setTimeout(180_000);

test("capture the Insights list and article editor", async ({ page }) => {
  mkdirSync(out, { recursive: true });
  await signIn(page);
  await page.goto("/admin/insights");
  await expect(page.getByRole("link", { name: "Fixture article" })).toBeVisible();
  await page.screenshot({ path: path.join(out, "insights-list.png"), fullPage: true });
  await page.goto("/admin/insights/1");
  await expect(page.getByLabel(/^Title/)).toHaveValue("Fixture article");
  await page.screenshot({ path: path.join(out, "insights-editor.png"), fullPage: true });
});
