// Optional UI regression check. The report itself has no dependencies.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { resolve } = require("node:path");
const { readFileSync } = require("node:fs");
async function verify() {
  const browser = await chromium.launch({
    executablePath: process.env.MP_CHROMIUM,
    headless: true,
  });
  try {
    for (const width of [1240, 375]) {
      const page = await browser.newPage({
        offline: true,
        viewport: { width, height: 940 },
      });
      const errors = [];
      page.on("request", (r) => {
        errors.push(r.url());
      });
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      const html = readFileSync(
        resolve(__dirname, "../examples/playground/index.html"),
        "utf8",
      );
      if (width === 375)
        await page.evaluate(() => {
          location.hash = "ar";
        });
      await page.setContent(html);
      assert.deepEqual(errors, []);
      const fit = async () =>
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      const verdict = () => page.textContent("#verdict");
      const click = (group, i) =>
        page
          .locator("#" + group + " button")
          .nth(i)
          .click();
      assert.equal(
        await page.locator("html").getAttribute("lang"),
        width === 375 ? "ar" : "en",
      );
      for (let lang = 0; lang < 2; lang++) {
        await click("demos", 0);
        if (process.env.MP_SCREENSHOTS)
          await page.screenshot({
            path: resolve(
              process.env.MP_SCREENSHOTS,
              "lab-" + width + "-" + lang + ".png",
            ),
          });
        for (let i = 0; i < 5; i++) {
          await click("demos", i);
          for (let j = 0; j < 3; j++) {
            await click("choices", j);
            assert.equal(
              await verdict(),
              i === 3 && j !== 2 ? "REVIEW" : j === 0 ? "BLOCK" : "PASS",
            );
            assert.equal(
              await page.locator(".snapshot.fail").count(),
              j === 0 ? 1 : 0,
            );
            await fit();
          }
        }
        await click("choices", 0);
        assert.equal(await page.locator("#order option").count(), 12);
        for (let k = 0; k < 12; k++) {
          await page.selectOption("#order", String(k));
          const count = await page.locator(".snapshot").count();
          assert.equal(await verdict(), count === 5 ? "BLOCK" : "PASS");
        }
        await page.click("summary");
        assert.match(await page.textContent("#tree"), /^[a-f0-9]{40}$/);
        await fit();
        await page.click("summary");
        const tree = await page.textContent("#tree");
        const dir = await page.locator("html").getAttribute("dir");
        await page.click("#language");
        assert.notEqual(await page.locator("html").getAttribute("dir"), dir);
        assert.equal(await page.textContent("#tree"), tree);
      }
      assert.deepEqual(errors, []);
      await page.close();
      console.log("Offline playground passed in English and Arabic at", width);
    }
  } finally {
    await browser.close();
  }
}
verify().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
