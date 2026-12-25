import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1380, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 890 },
      isMobile: width === 390,
      hasTouch: width === 390,
    });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("http://127.0.0.1:4173/?study=radial#atlas");
    await page
      .getByRole("button", { name: "Connections", exact: true })
      .click();
    await page.locator(".atlasPlate").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const options = page.locator(".studyChoices button");
    const shot = async (name) => {
      await page.mouse.move(1, 1);
      await page.waitForTimeout(360);
      await page.screenshot({
        path: "/tmp/atlas-" + name + "-" + width + ".png",
      });
      assert.ok(
        await page
          .locator(".surface:visible")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
    };
    for (let i = 0; i < 4; i++) {
      await options.nth(i).click();
      await shot(["radial", "packing", "voronoi", "sunburst"][i]);
      assert.equal(await page.locator(".branchStudy").count(), 5);
    }
    await page
      .locator("text.treeName, text.ringName")
      .filter({ hasText: "History" })
      .first()
      .click();
    for (let i = 0; i < 4; i++) {
      await options.nth(i).click();
      await shot("history" + i);
      assert.equal(await page.locator(".branchStudy").count(), 9);
    }
    await page.getByLabel("Filter by subgroup").selectOption("Thinker");
    await page.getByRole("button", { name: /Browse .* articles/ }).click();
    await page.locator(".leafList .row").first().waitFor();
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
