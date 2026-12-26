import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1340, 390, 320, 820]) {
    const mobile = width <= 390;
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      isMobile: mobile,
      hasTouch: mobile,
      reducedMotion: width === 320 ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.clock.setFixedTime(new Date("2026-12-26T12:00:00Z"));
    await page.goto(
      (process.env.PREVIEW || "http://127.0.0.1:4173/") + "#middle-ground",
    );
    const button = (name) => page.getByRole("button", { name, exact: true });
    await page.getByRole("timer").waitFor();
    assert.equal(await button("Meaning").count(), 0);
    assert.ok(page.url().endsWith("#middle-ground"));
    const map = page.locator(".bridgeMap canvas");
    const shot = async (name) => {
      await page.screenshot({ path: "/tmp/blend" + name + width + ".png" });
      assert.ok(
        await page
          .locator(".surface:visible")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        name + " overflow",
      );
    };
    if (mobile) {
      await button("Switch theme").click();
      await page.waitForTimeout(250);
    }
    await shot("Setup");
    for (const [i, letter] of [..."cbcdd"].entries()) {
      await page
        .locator(".mgChoices button")
        .nth(letter.charCodeAt(0) - 97)
        .click();
      await page.locator(".bridgeMap canvas[data-view=fit]").waitFor();
      if (i === 0) {
        assert.match(
          await page.locator(".mgRight").innerText(),
          /The Meaning of Life/,
        );
        await shot("Map");
        const before = await map.evaluate((el) => el.toDataURL());
        if (mobile) {
          const cdp = await page.context().newCDPSession(page);
          const box = await map.boundingBox();
          for (const [type, offset] of [
            ["touchStart", 0],
            ["touchMove", 48],
            ["touchEnd", 0],
          ])
            await cdp.send("Input.dispatchTouchEvent", {
              type,
              touchPoints:
                type === "touchEnd"
                  ? []
                  : [
                      {
                        x: box.x + box.width / 2 + offset,
                        y: box.y + box.height / 2,
                      },
                    ],
            });
          await cdp.detach();
        } else await map.press("ArrowRight");
        await page.locator(".bridgeMap canvas[data-view=rotated]").waitFor();
        assert.ok(before !== (await map.evaluate((el) => el.toDataURL())));
        await button("Reset view").click();
        await page.locator(".bridgeMap canvas[data-view=fit]").waitFor();
        await page.locator(".middleGround summary").click();
        assert.equal(await page.locator(".middleGround tbody tr").count(), 4);
        await page.locator(".middleGround table").scrollIntoViewIfNeeded();
        await shot("Scores");
        await page.locator(".middleGround summary").click();
      }
      if (i === 1) await shot("Win");
      if (i < 4) await button("Next pair").click();
    }
    await button("See results").click();
    await page
      .locator(".mgResults h2 strong")
      .filter({ hasText: "4 / 5" })
      .waitFor();

    await shot("Final");
    await page.goto(
      (process.env.PREVIEW || "http://127.0.0.1:4173/") +
        "#middle-ground-meaning",
    );
    await page
      .locator(".mgResults h2 strong")
      .filter({ hasText: "4 / 5" })
      .waitFor();
    await page.reload();
    await page
      .locator(".mgResults h2 strong")
      .filter({ hasText: "4 / 5" })
      .waitFor();
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
