import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e));
  await page.goto(
    (process.env.PREVIEW || "http://127.0.0.1:4173/") +
      "?race=/entries/peirce-benjamin/,/entries/peirce/&blind=1",
  );
  await page.getByRole("button", { name: "Start race" }).tap();
  await page
    .locator(".choices .primary")
    .filter({ hasText: "Peirce" })
    .waitFor();
  const canvas = page.locator(".raceMap canvas[data-physics=settled]");
  await canvas.waitFor();
  await page.getByLabel("Filter connections").fill("logic");
  await page.getByLabel("Filter connections").fill("");
  await page.getByLabel("Filter connections").blur();
  await page.waitForTimeout(250);
  // Locate the actual gold finish ring in the rendered canvas. Tap the
  // centre in CSS pixels, exercising hit testing and the real scoring path.
  const point = await canvas.evaluate((c) => {
    const pixels = c
      .getContext("2d")
      .getImageData(0, 0, c.width, c.height).data;
    let sx = 0,
      sy = 0,
      count = 0;
    for (let k = 0; k < pixels.length; k += 4)
      if (pixels[k] === 236 && pixels[k + 1] === 166 && pixels[k + 2] === 33) {
        sx += (k / 4) % c.width;
        sy += Math.floor(k / 4 / c.width);
        count++;
      }
    if (!count) throw Error("Missing finish ring");
    return {
      x: ((sx / count) * c.clientWidth) / c.width,
      y: ((sy / count) * c.clientHeight) / c.height,
    };
  });
  await canvas.tap({ position: point });
  await page.getByRole("heading", { name: "Perfect route!" }).waitFor();
  await page.getByText(/Personal best/).waitFor();
  assert.deepEqual(errors, []);
  console.log("Won race via touch on gold node");
} finally {
  await browser.close();
}
