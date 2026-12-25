import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { graph } from "../src/graph.mjs";
const data = JSON.parse(readFileSync("public/atlas.json"));
const g = graph(data);
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const mobile of [true, false]) {
    const page = await browser.newPage({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1340, height: 820 },
      hasTouch: mobile,
      isMobile: mobile,
      deviceScaleFactor: mobile ? 2 : 1,
    });
    page.setDefaultTimeout(12000);
    await page.goto(
      (process.env.PREVIEW || "http://127.0.0.1:4173/") + "#atlas",
    );
    await page
      .getByRole("button", { name: "Connections", exact: true })
      .click();
    const button = (name) => page.getByRole("button", { name, exact: true });
    const subgroup = "Latin American and Iberian Philosophy";
    const filter = page.getByLabel("Filter by subgroup");
    await filter.selectOption({ label: subgroup });
    const settled = () =>
      page.locator(".atlas canvas[data-physics=settled]").waitFor();
    await page.locator('.splitGraph canvas[data-count="11"]').waitFor();
    await settled();
    const canvas = page.locator(".splitGraph canvas");
    const box = await canvas.boundingBox();
    for (let i = 0; i < 3; i++) await button("Zoom in").click();
    await page.mouse.move(1, 1);
    await page.screenshot({
      path: "/tmp/atlas-zoom-" + mobile + ".png",
      scale: "css",
    });
    await button("Zoom out").click();
    const original = await canvas.elementHandle();
    const snapshot = () =>
      canvas.evaluate(async (el) => {
        await new Promise(requestAnimationFrame);
        return el.toDataURL();
      });
    const before = await snapshot();
    const tip = page.locator(".splitGraph .tip");
    let x, y;
    for (let i = 0; i < 100; i++) {
      x = Math.round(box.x + box.width / 2 + Math.cos(i) * i * 1.7);
      y = Math.round(box.y + box.height / 2 + Math.sin(i) * i * 1.7);
      await page.mouse.move(x, y);
      if (await tip.isVisible()) break;
    }
    const name = await tip.evaluate((el) => el.firstChild.textContent);
    const id = data.nodes.findIndex((n) => n.name === name);
    if (mobile) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    await button("Read article").waitFor();
    await settled();
    assert.equal(
      await page.locator(".atlas canvas").getAttribute("data-count"),
      String(new Set([id, ...g.adj[id]]).size),
    );
    assert.equal(await page.locator(".paneTop .focusName").textContent(), name);
    assert.ok(await original.evaluate((el) => el.isConnected));
    assert.deepEqual(await canvas.boundingBox(), box);
    assert.equal(await page.locator(".splitPane").count(), 2);
    assert.equal(await filter.inputValue(), subgroup);
    assert.ok(await page.locator(".splitPane .taxonomy").isVisible());
    assert.equal(await page.locator(".readingWindow").count(), 0);
    assert.equal(await button(mobile ? "Desk" : "Reading desk").count(), 0);
    await page.screenshot({
      path: "/tmp/atlas-local-" + mobile + ".png",
      scale: "css",
    });
    await button("Read article").click();
    await page
      .locator(".readingWindow.focused")
      .getByText(name, { exact: true })
      .first()
      .waitFor();
    await button("Minimize").click();
    await button("Back to atlas").click();
    await page.locator('.splitGraph canvas[data-count="11"]').waitFor();
    assert.equal(await filter.inputValue(), subgroup);
    await page.mouse.move(1, 1);
    await settled();
    assert.ok(
      before === (await snapshot()),
      "Expected identical graph pixels after returning",
    );
    console.log(
      mobile ? "touch" : "mouse",
      name,
      "neighbours, reader and return passed",
    );
    await page.close();
  }
} finally {
  await browser.close();
}
