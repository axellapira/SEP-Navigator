import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1340, height: 820 },
      hasTouch: mobile,
      isMobile: mobile,
    });
    page.setDefaultTimeout(10000);
    await page.goto(
      (process.env.PREVIEW || "http://127.0.0.1:4173/") + "#atlas",
    );
    await page
      .getByRole("button", { name: "Connections", exact: true })
      .click();
    const canvas = page.locator(".splitGraph canvas");
    const settled = () =>
      page.locator(".splitGraph canvas[data-physics=settled]").waitFor();
    await settled();
    const box = await canvas.boundingBox();
    const tip = page.locator(".splitGraph .tip");
    const title = () => tip.evaluate((el) => el.firstChild.textContent);
    let x, y;
    for (let i = 0; i < 40; i++) {
      x = Math.round(box.x + box.width / 2 + Math.cos(i) * i * 3);
      y = Math.round(box.y + box.height / 2 + Math.sin(i) * i * 3);
      await page.mouse.move(x, y);
      if (await tip.isVisible()) break;
    }
    const name = await title();
    const tx = Math.round(box.x + 44),
      ty = Math.round(box.y + 58);
    console.log(mobile ? "touch" : "mouse", name, "from", x, y, "to", tx, ty);
    const session = await page.context().newCDPSession(page);
    const touch = (type, touchPoints) =>
      session.send("Input.dispatchTouchEvent", { type, touchPoints });
    if (mobile) await touch("touchStart", [{ x, y }]);
    else await page.mouse.down();
    for (let j = 1; j <= 12; j++) {
      const u = x + ((tx - x) * j) / 12,
        v = y + ((ty - y) * j) / 12;
      if (mobile) await touch("touchMove", [{ x: u, y: v }]);
      else await page.mouse.move(u, v);
    }
    assert.ok(await canvas.getAttribute("data-dragging"));
    await page.waitForTimeout(100);
    if (mobile) await touch("touchEnd", []);
    else await page.mouse.up();
    // Observe the animation itself, not just a tooltip after cooling.
    const activeFrames = await canvas.evaluate(async (el) => {
      let count = 0;
      while (el.dataset.physics === "moving" && count < 200) {
        await new Promise(requestAnimationFrame);
        count++;
      }
      return count;
    });
    console.log("Frames after release", activeFrames);
    assert.ok(activeFrames > 15);
    await settled();
    assert.equal(
      await page.getByRole("button", { name: /Release pinned/ }).count(),
      0,
    );
    await page.mouse.move(tx + 23, ty + 19);
    await page.mouse.move(tx, ty);
    assert.notEqual((await tip.isVisible()) ? await title() : null, name);
    await page.close();
  }
} finally {
  await browser.close();
}
