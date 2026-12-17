import { expect, request, test, type Page } from "@playwright/test";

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

/**
 * A page a visitor cannot see (switched off, or not published). Next.js streams public pages, so a page found to be
 * missing after streaming began is a 200 with `noindex` and the not-found page; before streaming it is a 404.
 * Either way the visitor sees "Page not found." and search engines do not index it.
 */
export async function expectHiddenPage(_page: Page, path: string, hiddenText?: string) {
  // A fresh context: no Studio session cookie, as for a real visitor.
  const visitor = await request.newContext({ baseURL: test.info().project.use.baseURL });
  const response = await visitor.get(path);
  const body = await response.text();
  await visitor.dispose();
  expect([200, 404]).toContain(response.status());
  expect(body).toContain("Page not found.");
  expect(body).toMatch(/<meta name="robots" content="[^"]*noindex/);
  if (hiddenText) expect(body).not.toContain(hiddenText);
}
