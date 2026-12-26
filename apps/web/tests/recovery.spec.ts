import { test, expect } from "@playwright/test";

test("intake survives two gateway failures while the service wakes", async ({ page }) => {
  let reads = 0;
  await page.route("**/api/v1/models", async (route) => {
    reads++;
    if (reads <= 2) {
      await route.fulfill({ status: 502, body: "Gateway unavailable" });
    } else {
      await route.fulfill({ status: 200, json: { items: [] } });
    }
  });
  await page.goto("/new");
  await expect(page.getByText("No eligible model is available.")).toBeVisible();
  expect(reads).toBe(3);
});

test("an inaccessible model fails once without retries", async ({ page }) => {
  let reads = 0;
  await page.route("**/api/v1/models", async (route) => {
    reads++;
    await route.fulfill({ status: 403, json: { detail: "Access denied" } });
  });
  await page.goto("/new");
  await expect(page.getByRole("alert").filter({ hasText: "Access denied" })).toBeVisible();
  expect(reads).toBe(1);
});
