import { expect, test } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

type Asset = { id: number; revision: number; visibility: "public" | "private" };

test("an admin can switch an image private and back, with stale and invalid requests refused", async ({ page }) => {
  await signIn(page);

  const toPrivate = await studioFetch<Asset>(page, "/api/media/1/visibility", "POST", { expected_revision: 1, visibility: "private" });
  expect(toPrivate.status).toBe(200);
  expect((toPrivate.data as Asset).visibility).toBe("private");

  const stale = await studioFetch(page, "/api/media/1/visibility", "POST", { expected_revision: 1, visibility: "public" });
  expect(stale.status).toBe(409);

  const invalid = await studioFetch(page, "/api/media/1/visibility", "POST", { expected_revision: 2, visibility: "unlisted" });
  expect(invalid.status).toBe(400);

  const back = await studioFetch<Asset>(page, "/api/media/1/visibility", "POST", { expected_revision: 2, visibility: "public" });
  expect(back.status).toBe(200);
  expect((back.data as Asset).visibility).toBe("public");
});
