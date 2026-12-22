import { test, expect } from "@playwright/test";
test("original, evidence, appeal and share", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url());
  });
  await page.goto("/new");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await expect(
    page.getByText("exhibit-a-aware", { exact: false }).first(),
  ).toBeVisible();
  await click("Next");
  await page.locator("#age").fill("17");
  await click("Next");
  await expect(page.getByText(/Age must be/)).toBeVisible();
  await page.locator("#age").fill("38");
  await click("Next");
  await expect(page.getByText("Latest estimate")).toBeVisible();
  await expect(page.getByText(/^Saved /)).toBeVisible();
  await page.reload();
  await expect(page.locator("#annual_income")).toHaveValue("6,00,000");
  await click("Next");
  await click("Next");
  const start = page.getByRole("button", { name: "Start trial" });
  await expect(start).toBeDisabled();
  await page.getByRole("checkbox").check();
  await start.click();
  await expect(
    page.getByText("A verdict describes the ruling, not the applicant."),
  ).toBeVisible();
  await page
    .locator(".agents")
    .getByRole("button", { name: /Defense/ })
    .click();
  await expect(page.getByRole("heading", { name: /SHAP/ })).toBeVisible();
  await page.getByRole("button", { name: "Show as table" }).last().click();
  await expect(page.getByRole("table").first()).toBeVisible();
  await page.getByRole("button", { name: /Transcript/ }).click();
  await expect(
    page
      .getByRole("dialog")
      .locator("summary")
      .filter({ hasText: "trial.finished" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await click("Share");
  await click("Preview public record");
  await click("Publish to Hall");
  const shared = page.getByRole("dialog").getByRole("link");
  await expect(shared).toBeVisible();
  const url = (await shared.getAttribute("href"))!;
  const other = await page.context().browser()!.newPage();
  await other.goto(url);
  await expect(other.getByText(/Shared by an anonymous user/)).toBeVisible();
  await expect(other.getByText("Appeal this ruling")).toHaveCount(0);
  await other.close();
  if (!(await page.getByRole("dialog").isVisible())) await click("Share");
  await click("Stop sharing");
  await expect(page.getByRole("button", { name: "Stop sharing" })).toHaveCount(
    0,
  );
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Appeal this ruling" }).click();
  await expect(
    page.getByRole("button", { name: "File appeal" }),
  ).toBeDisabled();
  await page.locator("#loan_amount").fill("740000");
  await page.getByRole("checkbox").uncheck();
  await click("File appeal");
  await expect(page.getByText(/Abbreviated appeal/)).toBeVisible();
  await expect(
    page.getByText("A verdict describes the ruling, not the applicant."),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Case File", exact: true })
    .first()
    .click();
  await expect(
    page.frameLocator("iframe").getByText("Limitations"),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
