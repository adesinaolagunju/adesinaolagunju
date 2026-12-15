import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** An image field uploads straight from the computer: no library step, alt text from the file name. */
test("upload an album cover directly; the alt text comes from the file name", async ({ page, request }) => {
  await signIn(page);
  await page.goto("/admin/gallery");
  await page.getByRole("tab", { name: "Albums" }).click();
  await page.getByRole("button", { name: "New album" }).click();
  const dialog = page.getByRole("dialog", { name: "New album" });
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Upload image" }).click();
  // A 1×1 PNG.
  await (await chooser).setFiles({ name: "lagos-tech-summit-2024.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
  await expect(dialog.getByLabel("Alt text")).toHaveValue("Lagos tech summit 2024");
  await expect(dialog.getByRole("button", { name: "Upload a different image" })).toBeVisible();
  const state = (await (await request.get("http://127.0.0.1:14201/__e2e/state")).json()) as { media: { alt: string }[] };
  expect(state.media.some((item) => item.alt === "Lagos tech summit 2024")).toBe(true);
});

test("the alt text and caption of a chosen image can be changed in the form, and are saved to the image", async ({ page, request }) => {
  await signIn(page);
  await page.goto("/admin/gallery");
  await page.getByRole("tab", { name: "Albums" }).click();
  await page.getByRole("button", { name: "New album" }).click();
  const dialog = page.getByRole("dialog", { name: "New album" });
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Upload image" }).click();
  await (await chooser).setFiles({ name: "IMG_20240101_1234.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
  const alt = dialog.getByLabel("Alt text");
  await expect(alt).toHaveValue("Photo");
  await alt.fill("Speaker on stage at the Lagos summit");
  await alt.press("Enter");
  await expect(dialog.getByText("Saved to the image.")).toBeVisible();
  // Enter saved the detail; it did not submit the album form.
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Caption").fill("Opening keynote");
  await dialog.getByLabel(/^Title/).click();
  await expect(dialog.getByText("Saved to the image.")).toBeVisible();
  const state = (await (await request.get("http://127.0.0.1:14201/__e2e/state")).json()) as { media: { alt: string; caption: string }[] };
  expect(state.media.some((item) => item.alt === "Speaker on stage at the Lagos summit" && item.caption === "Opening keynote")).toBe(true);
});

test("a certificate image shows its preview as soon as it is uploaded, before the credential is saved", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/experience?tab=credentials");
  await page.getByRole("button", { name: "New entry" }).click();
  const dialog = page.getByRole("dialog");
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Upload image" }).click();
  await (await chooser).setFiles({ name: "cloud-practitioner-certificate.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
  await expect(dialog.getByRole("img", { name: "Cloud practitioner certificate" })).toBeVisible();
  await expect(dialog.getByText("No image chosen.")).toHaveCount(0);
});
