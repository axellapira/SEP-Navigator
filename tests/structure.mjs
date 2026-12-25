import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1340, 390, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      isMobile: width < 600,
      hasTouch: width < 600,
    });
    page.setDefaultTimeout(5500);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    const shot = async (name) => {
      await page.mouse.move(1, 1);
      await page.waitForTimeout(480);
      await page.screenshot({ path: "/tmp/tree-" + name + width + ".png" });
      assert.ok(
        await page
          .locator(".surface:visible")
          .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      );
    };
    await page.goto(
      (process.env.PREVIEW || "http://127.0.0.1:4173/") + "#atlas",
    );
    await page.locator('.atlasMeaning canvas[data-count="1746"]').waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Meaning", exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    await shot("home");
    await click("Compare axes");
    await click("Connections");
    await page.locator(".atlasPlate").waitFor();
    assert.equal(await page.locator(".studyChoices").count(), 0);
    await shot("split");
    await page.locator("text.treeName").filter({ hasText: "History" }).click();
    await page.locator('.splitGraph canvas[data-count="599"]').waitFor();
    await shot("history");
    await page
      .locator("text.topicType")
      .filter({ hasText: "Thinkers" })
      .click();
    await page.locator(".articleTip").first().waitFor();
    assert.equal(await page.locator(".articleTip").count(), 476);
    await shot("dense");
    await click("Zoom into article tree");
    await shot("zoom");
    const plus = page.getByRole("button", { name: "Zoom into article tree" });
    for (let step = 0; step < 6 && (await plus.isEnabled()); step++)
      await plus.click();
    assert.equal(await page.locator(".articleTip text").count(), 476);
    await shot("labels");
    const first = page.locator(".articleTip").first();
    const dot = await first.locator("rect").boundingBox();
    const area = await page.locator(".leafViewport").boundingBox();
    assert.ok(dot.y > area.y && dot.y + dot.height < area.y + area.height);
    await first.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    const titleTwo = await page
      .locator(".articleTip")
      .nth(1)
      .getAttribute("aria-label");
    await page.locator(".focusName").filter({ hasText: titleTwo }).waitFor();
    await click("Back to atlas");
    await click("Fit article tree");
    await click("Browse 476 articles");
    await page.getByLabel("Filter articles").fill("Plato");
    await page.locator(".leafList .row").first().waitFor();
    await click("Back one level");
    await page
      .locator("text.topicType")
      .filter({ hasText: "Latin America" })
      .click();
    await page.locator('.splitGraph canvas[data-count="11"]').waitFor();
    await shot("citations");
    assert.equal(await page.locator(".articleTip").count(), 11);
    const tip = page.locator(".articleTip").nth(2);
    const title = await tip.getAttribute("aria-label");
    const box = await tip.locator("rect").boundingBox();
    if (width < 600)
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.locator(".focusName").filter({ hasText: title }).waitFor();
    assert.equal(await page.locator(".readingWindow:visible").count(), 0);
    await click("Back to atlas");
    await click("Browse 11 articles");
    await page.locator(".leafList .row").first().waitFor();
    await click("Meaning");
    await page.locator('.mapPlot canvas[data-count="11"]').waitFor();
    await page.getByLabel("X axis", { exact: true }).waitFor();
    await click("Overview");
    await shot("meaning");
    await page.locator(".mapDetail .row").first().click();
    const selected = await page
      .getByLabel("Find an article", { exact: true })
      .inputValue();
    await click("Connections");
    await page.locator(".focusName").filter({ hasText: selected }).waitFor();
    await page.goBack();
    await page.locator(".mapPlot canvas").waitFor();
    assert.equal(
      await page.getByLabel("Find an article", { exact: true }).inputValue(),
      selected,
    );
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
