// From the root, install gifenc@1.0.3 and pngjs@7.0.0 under .local/demo.
const fs = require("node:fs");
const { chromium } = require("../apps/web/node_modules/playwright");
const { PNG } = require("../.local/demo/node_modules/pngjs");
const { GIFEncoder, quantize, applyPalette } = require("../.local/demo/node_modules/gifenc");

async function record() {
  const origin = new URL(process.argv[2] || "http://localhost:3000").origin;
  const browser = await chromium.launch();
  const page = await browser.newPage({
    baseURL: origin, viewport: {width: 1280, height: 850}, reducedMotion: "reduce",
  });
  page.setDefaultTimeout(120000);
  const gif = GIFEncoder();
  const output = "docs/demo";
  fs.mkdirSync(output, {recursive: true});
  let id, count = 0;
  page.on("response", async response => {
    if (response.status() === 201 && response.url() === origin + "/api/v1/cases")
      id = (await response.json()).id;
  });
  async function frame(name) {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(650);
    const bytes = await page.screenshot();
    if (name) fs.writeFileSync(output + "/" + name + ".png", bytes);
    const {data, width, height} = PNG.sync.read(bytes);
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), width, height, {palette, delay: 5000});
    count++;
  }
  const button = name => page.getByRole("button", {name, exact: true}).first();
  try {
    await page.goto("/");
    await page.locator(".rulingRead h2").waitFor();
    await frame();
    await page.goto("/new");
    await page.getByText("exhibit-a-aware", {exact:false}).first().waitFor();
    await frame();
    await button("Next").click();
    await page.locator("#age").fill("38");
    await frame();
    await button("Next").click();
    await page.getByText("Latest estimate").waitFor();
    await page.getByText(/^Saved /).waitFor();
    await frame();
    await button("Next").click();
    await frame();
    await button("Next").click();
    await page.getByRole("checkbox").check();
    await frame();
    await button("Start trial").click();
    await page.getByText("A verdict describes the ruling, not the applicant.").waitFor();
    await page.evaluate(() => scrollTo(0, 0));
    await frame("trial");
    for (const role of [/Prosecutor/, /Defense/, /Expert/, /Judge/]) {
      await page.locator(".agents").getByRole("button", {name:role}).click();
      await page.locator(".agents").evaluate(el => el.scrollIntoView({block:"start"}));
      await frame();
    }
    await page.getByRole("button", {name:/Transcript/}).click();
    await page.getByRole("dialog").locator("summary").filter({hasText:"trial.finished"}).waitFor();
    await page.getByRole("button", {name:/Jump to latest/}).click();
    await frame();
    if (count !== 12) throw Error("Incomplete walkthrough");
    gif.finish();
    fs.writeFileSync(output + "/walkthrough.gif", gif.bytes());
  } finally {
    try {
      if (id) {
        const result = await page.request.delete(origin + "/api/v1/cases/" + id, {
          headers: {Origin:origin},
        });
        if (!result.ok()) throw Error("Demo case cleanup failed");
      }
    } finally {
      await browser.close();
    }
  }
}
record().catch(error => {console.error(error); process.exitCode = 1;});
