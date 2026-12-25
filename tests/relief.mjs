import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1340, height: 820 },
  });
  await page.goto(process.env.PREVIEW || "http://127.0.0.1:4173/");
  const canvas = page.locator(".depth-image__canvas");
  await canvas.waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "/tmp/relief-cover.png" });
  await page.getByRole("button", { name: "Pause Game of Life" }).click();
  const bounds = await canvas.boundingBox();
  const samples = [];
  for (const x of [100, 1240]) {
    await page.mouse.move(x, 160);
    await page.waitForTimeout(1100);
    assert.deepEqual(await canvas.boundingBox(), bounds);
    samples.push(
      await canvas.screenshot({ path: "/tmp/relief-" + x + ".png" }),
    );
  }
  assert(!samples[0].equals(samples[1]));
} finally {
  await browser.close();
}
