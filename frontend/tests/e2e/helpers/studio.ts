import { expect, type Page } from "@playwright/test";

export async function signIn(page: Page): Promise<void> {
  await page.goto("/admin");
  await page.getByLabel("Username").fill("fixture-admin");
  await page.getByLabel("Password").fill("fixture-passphrase");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
}

type StudioResult<T> = { status: number; data: T | null };

export async function studioFetch<T = unknown>(
  page: Page,
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE" = "GET",
  body?: Record<string, unknown>,
): Promise<StudioResult<T>> {
  return page.evaluate(async ({ path, method, body }) => {
    const csrf = await fetch("/api/admin/csrf", { cache: "no-store" });
    const token = (await csrf.json()).token as string;
    const response = await fetch(path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": token,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
    });
    const data = await response.json().catch(() => null);
    return { status: response.status, data };
  }, { path, method, body });
}
