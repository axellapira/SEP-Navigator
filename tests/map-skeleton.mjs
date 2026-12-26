import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome" });
const url = (process.env.PREVIEW || "http://127.0.0.1:4173/") + "#atlas";
try {
  for (const width of [1340, 390, 320, 820]) {
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      reducedMotion: width === 320 ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(6000);
    let release;
    const gate = new Promise((done) => {
      release = done;
    });
    await page.route("**/semantic.bin", async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page
      .getByRole("button", { name: "Connections", exact: true })
      .waitFor();
    const skeleton = page.getByRole("status", { name: "Loading the map" });
    await skeleton.waitFor();
    await page.locator("#opening").waitFor({ state: "detached" });
    await page.evaluate(() => document.fonts.ready);
    if (width === 390) {
      await page.getByRole("button", { name: "Switch theme" }).click();
      await page.locator('html[data-theme="dark"]').waitFor();
      await page.waitForTimeout(250);
    }
    assert.equal(await page.getByText(/Loading the reading map/).count(), 0);
    assert.equal(
      await skeleton.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      true,
    );
    if (width === 320)
      assert.equal(
        await skeleton.evaluate((el) => getComputedStyle(el).animationName),
        "none",
      );
    await page.screenshot({ path: "/tmp/map-skeleton-" + width + ".png" });
    const before = await page.locator(".mapPlot").boundingBox();
    release();
    await page.locator(".mapPlot canvas").waitFor();
    assert.equal(await skeleton.count(), 0);
    await page.waitForTimeout(180);
    const after = await page.locator(".mapPlot").boundingBox();
    console.log(width, before, after);
    assert.ok(
      Math.abs(before.y - after.y) < 2 &&
        Math.abs(before.width - after.width) < 2 &&
        Math.abs(before.height - after.height) < 2,
    );
    await page.close();
  }
  const page = await browser.newPage();
  await page.route("**/semantic.bin", (r) => r.abort());
  await page.goto(url);
  await page.getByText(/Similarity map unavailable/).waitFor({ timeout: 5000 });
  assert.equal(await page.locator(".mapSkeleton").count(), 0);
  console.log("Map failure clears skeleton");
} finally {
  await browser.close();
}
