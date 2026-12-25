import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:4173/");
  await page.locator(".cover h1").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  for (const [width, height] of [
    [1340, 820],
    [390, 844],
    [320, 650],
    [820, 880],
    [1600, 800],
    [768, 540],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(330);
    await page.screenshot({ path: "/tmp/mast" + width + ".png" });
    const metrics = await page.evaluate(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect();
      const t = rect(".cover h1"),
        p = rect(".plaster"),
        c = rect(".enter");
      return {
        width: document.querySelector(".cover").scrollWidth,
        lines: Math.round(
          t.height /
            parseFloat(
              getComputedStyle(document.querySelector(".cover h1")).lineHeight,
            ),
        ),
        overlap: Math.round(t.bottom - p.top),
        cta: c.bottom,
      };
    });
    assert.equal(metrics.width, width);
    assert.equal(metrics.lines, width <= 760 ? 2 : 1);
    assert.ok(metrics.overlap > 12);
    assert.ok(metrics.cta <= height);
    console.log(width, metrics);
  }
} finally {
  await browser.close();
}
