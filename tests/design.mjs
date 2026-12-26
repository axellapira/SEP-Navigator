import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1340, 390, 320, 820]) {
    const mobile = width < 760;
    const page = await browser.newPage({
      viewport: { width, height: mobile ? 844 : 820 },
      hasTouch: mobile,
      isMobile: mobile,
      deviceScaleFactor: 1,
    });
    page.setDefaultTimeout(7000);
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    const shot = async (label) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(720);
      await page.screenshot({ path: "/tmp/design-" + label + width + ".png" });
      const overflow = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            "main,.cover,.frontispiece,.preface,.mast,.entrypoints,.workspace,.splitPane,.atlas,header",
          ),
        ]
          .filter((e) => e.scrollWidth > e.clientWidth + 3)
          .map((e) => [e.className, e.scrollWidth, e.clientWidth]),
      );
      assert.deepEqual(overflow, [], width + " " + label);
    };
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    await page.goto("http://127.0.0.1:4173/");
    await page.getByRole("button", { name: "Open the atlas" }).waitFor();
    await shot("home");
    await click("Open the atlas");
    await page.locator(".atlasMeaning canvas").waitFor();
    await shot("meaning");
    await click("Connections");
    await page.locator(".splitGraph canvas[data-physics=settled]").waitFor();
    await shot("atlas");
    await click("Games");
    await click("Speedrun");
    await page.locator(".raceSetup").waitFor();
    await shot("Speedrun");
    console.log(width, errs);
    assert.equal(errs.length, 0);
    await page.close();
  }
} finally {
  await browser.close();
}
