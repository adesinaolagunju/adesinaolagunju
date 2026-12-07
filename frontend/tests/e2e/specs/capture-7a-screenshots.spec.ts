import { test } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";

/** Phase 7a screenshots into report/70-current-state-audit/assets/phase-7a/. Runs with CAPTURE_7A=1. */
const out = path.resolve(__dirname, "..", "..", "..", "..", "report", "70-current-state-audit", "assets", "phase-7a");
const viewports = [
  { name: "1440x900", width: 1440, height: 900 },
  { name: "390x844", width: 390, height: 844 },
];
const fixtureBackend = "http://127.0.0.1:14201";

test.skip(process.env.CAPTURE_7A !== "1", "screenshots are captured on request (CAPTURE_7A=1)");
test.setTimeout(600_000);

for (const viewport of viewports) {
  test(`capture the Phase 7a screens at ${viewport.name}`, async ({ page, request }) => {
    mkdirSync(out, { recursive: true });
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const shot = (name: string) => page.screenshot({ path: path.join(out, `${name}-${viewport.name}.png`), fullPage: true });

    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await shot("home");
    await page.goto("/about");
    await shot("about");
    await page.goto("/contact");
    await shot("contact");
    await page.goto("/work/axe-missing-project");
    await shot("not-found");
    await request.post(`${fixtureBackend}/__fixture/outage`, { data: { mode: "503" } });
    try {
      await page.goto("/insights/capture-outage-check");
      await shot("outage");
    } finally {
      await request.post(`${fixtureBackend}/__fixture/outage`, { data: { mode: "off" } });
    }
  });
}
