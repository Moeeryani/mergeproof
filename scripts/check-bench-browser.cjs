const { chromium } = require("playwright");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const assert = require("node:assert/strict");

async function check() {
  const html = readFileSync(
    resolve(__dirname, "../benchmark/mergeproof-bench/index.html"),
    "utf8",
  );
  const browser = await chromium.launch({
    executablePath: process.env.MP_CHROMIUM,
    headless: true,
  });
  try {
    for (const width of [1200, 375]) {
      const page = await browser.newPage({
        viewport: { width, height: 950 },
        offline: true,
      });
      const errors = [];
      page.on("request", (r) => errors.push(r.url()));
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      await page.setContent(html);
      const press = (name) =>
        page.getByRole("button", { name, exact: true }).click();
      const fits = async () =>
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        );
      assert.deepEqual(errors, []);
      assert.equal(await page.locator("#metrics tbody tr").count(), 3);
      await fits();
      if (process.env.MP_SCREENSHOTS)
        await page.screenshot({
          path: resolve(process.env.MP_SCREENSHOTS, "bench-" + width + ".png"),
        });
      await press("Next");
      assert.match(await page.innerText("#count"), /^9–16 of 256/);
      await press("Previous");
      await press("Markers");
      await page.fill("#search", "actions/cache");
      assert.equal(await page.locator("#records tbody tr").count(), 2);
      assert.match(await page.innerText("#records"), /Unconfirmed/);
      await press("Projects");
      assert.match(await page.innerText("#count"), /of 496/);
      await press("Mutations");
      await page.selectOption("#tier", "E2");
      assert.equal(await page.locator("#metrics tbody tr").count(), 2);
      assert.match(await page.innerText("#metrics"), /66\.67%/);
      await press("Mutation discrepancies");
      assert.equal(await page.locator("#records tbody tr").count(), 8);
      await fits();
      assert.deepEqual(errors, []);
      await page.close();
      console.log("Passed offline dashboard at", width);
    }
  } finally {
    await browser.close();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
