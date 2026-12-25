import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 900, height: 760 },
    deviceScaleFactor: 2,
  });
  await page.goto((process.env.PREVIEW || "http://127.0.0.1:4173/") + "#atlas");
  await page.getByRole("button", { name: "Connections", exact: true }).click();
  await page
    .getByLabel("Filter by subgroup")
    .selectOption({ label: "Latin American and Iberian Philosophy" });
  const canvas = page.locator(
    '.splitGraph canvas[data-count="11"][data-physics="settled"]',
  );
  await canvas.waitFor();
  // Measure the purple square on the actual canvas, including highlight overlays.
  // Anchor the wheel to the middle of a node so the same pixels stay in view.
  const anchor = await canvas.evaluate((el) => {
    const ctx = el.getContext("2d"),
      { width: w, height: h } = el;
    const pixels = ctx.getImageData(0, 0, w, h).data;
    const purple = (x, y) => {
      const i = (y * w + x) * 4;
      return pixels[i + 2] > 140 && pixels[i + 1] < 105 && pixels[i + 3] > 210;
    };
    for (let y = 50; y < h - 50; y += 2)
      for (let x = 50; x < w - 100; x += 2) {
        if (
          [
            [0, 0],
            [5, 0],
            [-5, 0],
            [0, 5],
            [0, -5],
          ].every(([a, b]) => purple(x + a, y + b))
        ) {
          let l = x,
            r = x,
            t = y,
            b = y;
          while (purple(l - 1, y)) l--;
          while (purple(r + 1, y)) r++;
          while (purple(x, t - 1)) t--;
          while (purple(x, b + 1)) b++;
          return {
            x: Math.round((l + r + 1) / 4),
            y: Math.round((t + b + 1) / 4),
          };
        }
      }
  });
  assert.ok(anchor);
  const box = await canvas.boundingBox();
  const sample = () =>
    canvas.evaluate(async (el, { x, y }) => {
      await new Promise(requestAnimationFrame);
      const p = el.getContext("2d").getImageData(x * 2 - 24, y * 2, 48, 1).data;
      // Ignore the separate focus outline and measure only contiguous fill.
      const filled = (i) => p[i + 2] > 140 && p[i + 1] < 105 && p[i + 3] > 210;
      let left = 24 * 4,
        right = left;
      while (filled(left - 4)) left -= 4;
      while (filled(right)) right += 4;
      return (right - left) / 16;
    }, anchor);
  const radius = await sample();
  const move = () => page.mouse.move(box.x + anchor.x, box.y + anchor.y);
  await move();
  await page.locator(".splitGraph .tip").waitFor();
  const hover = await sample();
  console.log({ radius, hover });
  assert.ok(Math.abs(hover - radius) <= 0.5, "hover resized a node");
  let z = 1;
  for (const deltaY of [
    -100, -100, -100, -100, -100, -100, -100, 100, 100, 100, 100, 100, 100, 100,
  ]) {
    await canvas.evaluate(
      (el, { x, y, deltaY }) => {
        const rect = el.getBoundingClientRect();
        el.dispatchEvent(
          new WheelEvent("wheel", {
            clientX: rect.left + x,
            clientY: rect.top + y,
            deltaY,
            cancelable: true,
          }),
        );
      },
      { ...anchor, deltaY },
    );
    z = Math.max(1, z * Math.exp(-deltaY * 0.002));
    const measured = await sample();
    const expected = radius * Math.min(2, Math.sqrt(z));
    assert.ok(
      Math.abs(measured - expected) < 0.8,
      JSON.stringify({ measured, expected, z }),
    );
    await move();
    const after = await sample();
    assert.ok(
      Math.abs(measured - after) <= 0.5,
      JSON.stringify({ measured, after, z }),
    );
  }
  console.log("14 wheel frames and hover transitions passed");
} finally {
  await browser.close();
}
