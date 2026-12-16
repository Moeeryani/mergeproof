// Optional local browser smoke test for a report from benchmark/impact.mjs.
const { chromium } = require("playwright");
const { readFileSync } = require("node:fs");
const assert = require("node:assert/strict");

async function check() {
  const html = readFileSync(process.argv[2], "utf8");
  const browser = await chromium.launch({
    executablePath: process.env.MP_CHROMIUM || undefined,
    headless: true,
  });
  try {
    for (const width of [1200, 375]) {
      const page = await browser.newPage({
        viewport: { width, height: 910 },
        offline: true,
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.toString()));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      await page.setContent(html);
      page.setDefaultTimeout(5000);
      await page.selectOption("#focus", "db/002_contact.sql");
      assert.match(
        await page.locator("#down").textContent(),
        /Distance 2.*frontend\/profile.ts/,
      );
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
      await page.locator("#down button").last().click();
      assert.equal(await page.inputValue("#focus"), "frontend/profile.ts");
      await page.selectOption("#kind", "rest");
      assert.equal(await page.locator("#up button").count(), 1);
      await page.fill("#filter", "missing email");
      assert.match(await page.locator("output").textContent(), /^[1-9]/);
      await page.click("#clear");
      await page.selectOption("#severity", "Warning");
      assert.ok(await page.locator("#signals tbody tr:visible").count());
      assert.equal(await page.locator("#edges tbody tr:not([hidden])").count(), 0);
      await page.fill("#filter", "absent.search.term");
      assert.match(await page.locator("output").textContent(), /^0 of/);
      await page.click("#clear");
      assert.equal(await page.locator("tr[hidden]").count(), 0);
      assert.deepEqual(errors, []);
      await page.close();
      console.log("Chromium", browser.version(), width, "OK");
    }
  } finally {
    await browser.close();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
