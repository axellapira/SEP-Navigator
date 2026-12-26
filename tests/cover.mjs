import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1340, 390, 320]) {
    const mobile = width < 760;
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      hasTouch: mobile,
      isMobile: mobile,
      reducedMotion: width === 320 ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const button = (name) => page.getByRole("button", { name, exact: true });
    await page.goto(process.env.PREVIEW || "http://127.0.0.1:4173/");
    await button("Open the atlas").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200);
    const controls = await page.locator(".lifeControls").boundingBox();
    assert.ok(controls.x >= 0 && controls.x + controls.width <= width);
    const clip = () =>
      page.locator(".portrait clipPath path").getAttribute("d");
    assert.ok((await clip()).length > 100);
    const title = page.getByRole("heading", {
      name: /An atlas of philosophy/i,
    });
    await title.waitFor();
    const menu = page.getByRole("navigation", { name: "Main" });
    assert.equal(await menu.locator("button > svg").count(), 0);
    assert.equal(
      await page
        .locator(
          ".cover .logo,.cover .edition,.citationTrail,.routes,.colophon",
        )
        .count(),
      0,
    );
    assert.equal(
      await page
        .locator(".cover")
        .evaluate((el) =>
          getComputedStyle(el).getPropertyValue("--accent").trim(),
        ),
      "#8c1515",
    );
    await button("Switch theme").click();
    await page.locator('html[data-theme="dark"]').waitFor();
    await page.waitForTimeout(600);
    assert.equal(await page.locator(".contours").count(), 0);
    assert.ok(
      await page.locator(".lifeStudy").evaluate((el) => {
        const pixels = el
          .getContext("2d")
          .getImageData(0, 0, el.width, el.height).data;
        for (let k = 0; k < pixels.length; k += 4)
          if (pixels[k + 3] && pixels[k + 1] > 150) return false;
        return true;
      }),
    );
    if (width === 1340) {
      await button("Pause Game of Life").click();
      const board = () =>
        page.locator(".lifeStudy").evaluate((el) => el.toDataURL());
      const frozen = await board();
      const frozenEdge = await clip();
      await button("Draw cells").click();
      await page.locator(".lifeStudy").click({ position: { x: 365, y: 228 } });
      assert.notEqual(await board(), frozen);
      assert.notEqual(await clip(), frozenEdge);
      await page.locator(".lifeStudy").click({ position: { x: 45, y: 80 } });
      const drawn = await board();
      await button("Draw cells").click();
      assert.equal(await board(), drawn);
      await button("Reset cells").click();
      assert.equal(
        await page.locator(".lifeControls span").innerText(),
        "GEN 0000",
      );
      const reset = await board();
      await page.mouse.move(65, 185);
      await page.waitForTimeout(750);
      const canvas = page.locator(".depth-image__canvas");
      const a = await canvas.screenshot();
      await page.mouse.move(1260, 185);
      await page.waitForTimeout(750);
      const b = await canvas.screenshot();
      assert.equal(await board(), reset);
      await button("Open the atlas").hover();
      assert.equal(await board(), reset);
      assert(!a.equals(b));
      await button("Play Game of Life").click();
      await page.waitForTimeout(500);
      assert.notEqual(await board(), reset);
      await button("Open the atlas").hover();
      const cta = button("Open the atlas");
      const layer = cta.locator(".buttonCells");
      assert.equal(
        await cta.evaluate((el) => getComputedStyle(el).backgroundColor),
        "rgb(140, 21, 21)",
      );
      await page.mouse.move(55, 161);
      await layer.waitFor({ state: "visible" });
      const aFrame = await layer.evaluate((el) => el.toDataURL());
      await page.waitForTimeout(195);
      assert.notEqual(await layer.evaluate((el) => el.toDataURL()), aFrame);
      await layer.waitFor({ state: "hidden", timeout: 1500 });
      await cta.hover();
    }
    await page.screenshot({ path: "/tmp/sepnight" + width + ".png" });
    const atlas = menu.getByRole("button", { name: "Atlas", exact: true });
    if (mobile) await atlas.tap();
    else await atlas.press("Enter");
    await page.locator(".atlasMeaning canvas").waitFor();
    await button("Connections").click();
    await page.locator(".splitGraph canvas").waitFor();
    await page.locator(".splitPane .taxonomy").waitFor();
    assert.equal(await page.locator(".atlas .switch").count(), 0);
    await button("SEP Navigator").click();
    await title.waitFor();
    assert.equal(await page.locator(".cover[data-entrance]").count(), 0);
    assert.deepEqual(errors, []);
    console.log(width, "lighting, theme, navigation and return passed");
    await page.close();
  }
} finally {
  await browser.close();
}
