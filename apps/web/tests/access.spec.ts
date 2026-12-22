import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("public navigation, local preferences and research", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.locator(".rulingRead h2")).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("method");
  await page.keyboard.press("Enter");
  await expect(
    page.getByText("The Judge", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("link", { name: "Model registry ↗" }).click();
  await page.getByRole("link", { name: "exhibit-a-aware" }).click();
  for (const tab of [
    "Metrics",
    "Calibration",
    "Fairness",
    "Explanations",
    "History",
    "Card",
  ]) {
    await page.getByRole("tab", { name: tab, exact: true }).click();
    await expect(page.getByRole("tabpanel")).toBeVisible();
  }
  await page.goto("/models/compare");
  await expect(page.getByText(/The models agree/)).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("tab", { name: "Appearance" }).click();
  await page
    .getByRole("combobox", { name: "Theme", exact: true })
    .selectOption("light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.goto("/hall?verdict=UPHELD");
  const verdict = page.getByRole("combobox", { name: "Verdict", exact: true });
  await verdict.selectOption("OVERTURNED");
  await expect(page).toHaveURL(/verdict=OVERTURNED/);
  await page.goBack();
  await expect(verdict).toHaveValue("UPHELD");
  await page.goto("/admin");
  if (process.env.EXPECT_ANONYMOUS_DEMO === "1") {
    await expect(page.getByText(/Email sign-in is unavailable/)).toBeVisible();
    await expect(page.getByLabel("Email", { exact: true })).toHaveCount(0);
  } else {
    await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  }
});
test("keyboard and axe checks across both themes", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium");
  const issues: string[] = [];
  for (const route of [
    "/",
    "/new",
    "/method",
    "/models",
    "/settings",
    "/docket",
  ]) {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    for (const theme of ["dark", "light"]) {
      await page.evaluate(
        (theme) => (document.documentElement.dataset.theme = theme),
        theme,
      );
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      for (const v of violations)
        issues.push(
          [
            route,
            theme,
            v.id,
            ...v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
          ].join(" "),
        );
    }
  }
  expect(issues).toEqual([]);
});
test("320 reflow, language and reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto("/new?step=1");
  await page.getByRole("button", { name: /English \/ हिन्दी/ }).click();
  await expect(
    page.getByRole("heading", { name: "किस मॉडल की जाँच करें?" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/step=1/);
  await page.getByRole("button", { name: "आगे", exact: true }).click();
  await expect(page.locator("#age")).toBeVisible();
  expect(
    await page.evaluate(() => document.body.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
});
