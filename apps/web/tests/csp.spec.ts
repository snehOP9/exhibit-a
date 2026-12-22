import { expect, test } from "@playwright/test";

test("each document gets a fresh nonce and blocks untrusted inline scripts", async ({
  page,
}) => {
  const nonces = new Set<string>();
  // Test a parser-inserted tag. A trusted script creating another script
  // dynamically has different semantics under strict-dynamic.
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const response = await route.fetch();
    const html = await response.text();
    const probe =
      '<script id="nonce-probe">document.documentElement.dataset.untrusted="ran"</script>';
    await route.fulfill({
      response,
      body: html.replace("</head>", probe + "</head>"),
    });
  });
  for (const route of ["/", "/", "/hall", "/models", "/method"]) {
    const response = await page.goto(route);
    const policy = response?.headers()["content-security-policy"] ?? "";
    const scripts = policy.match(/script-src ([^;]+)/)?.[1] ?? "";
    const nonce = scripts.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();
    expect(scripts).not.toContain("unsafe-inline");
    expect(nonces.has(nonce!)).toBe(false);
    nonces.add(nonce!);
    const rendered = await page
      .locator("script:not([src]):not(#nonce-probe)")
      .evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLScriptElement).nonce),
      );
    expect(rendered.length).toBeGreaterThan(0);
    expect(new Set(rendered)).toEqual(new Set([nonce]));
    await expect(page.locator("#nonce-probe")).toHaveCount(1);
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-untrusted",
      "ran",
    );
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
});
