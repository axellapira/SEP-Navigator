import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1340, 390, 320, 820]) {
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      isMobile: width < 760,
      hasTouch: width < 760,
    });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const button = (name) => page.getByRole("button", { name, exact: true });
    const check = async (view) => {
      await page.screenshot({
        path: "/tmp/race" + view + width + ".png",
        scale: "css",
      });
      assert.ok(
        await page
          .locator(".race" + view)
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        view + " overflow at " + width,
      );
    };
    await page.goto(
      (process.env.PREVIEW || "http://127.0.0.1:4173/") + "#speedrun",
    );
    await button("Start race").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await check("Setup");
    const ends = page.locator(".raceCard .matchup h2");
    const start = await ends.first().boundingBox();
    const target = await ends.last().boundingBox();
    const course = await page.locator(".raceCard .raceCourse").boundingBox();
    assert.ok(
      start.x + start.width < target.x &&
        course.x <= start.x + 1 &&
        course.x + course.width >= target.x + target.width - 1,
      "Course should span the two article titles",
    );
    assert.equal(await button("Daily").count(), 0);
    assert.equal(await button("Custom").count(), 0);
    assert.equal(await page.locator(".raceSetup svg").count(), 0);
    const firstPair = await ends.allTextContents();
    await button("Shuffle").click();
    const secondPair = await ends.allTextContents();
    assert.ok(secondPair.every((title) => !firstPair.includes(title)));
    assert.equal(await button("Blind").count(), 0);
    assert.equal(await button("Random entry").count(), 0);
    assert.equal(await button("Surprise me").count(), 1);
    if (width === 1340) {
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", {
          value: {
            writeText: async (text) => {
              window.challengeURL = text;
            },
          },
        });
      });
      await page.locator(".raceFilters summary").click();
      const filters = page.locator(".raceFilters input");
      await filters.first().check();
      await button("Share challenge").click();
      await button("Copied").waitFor();
      const url = await page.evaluate(() => window.challengeURL);
      await page.goto(url);
      await page.locator(".raceFilters summary").click();
      assert.deepEqual(await ends.allTextContents(), secondPair);
      assert.ok(await filters.first().isChecked());
      for (let i = 1; i < (await filters.count()); i++)
        await filters.nth(i).check();
      assert.ok(await button("Start race").isDisabled());
      await button("Clear exclusions").click();
      await page.locator(".raceFilters summary").click();
    }
    const distance = parseInt(
      (await page.locator(".racePar").innerText()).match(/\d+/)[0],
    );
    assert.equal(await page.locator(".raceCourse span").count(), distance + 1);
    await button("Start race").click();
    await page.locator(".raceMap canvas").waitFor();
    await page.waitForTimeout(500);
    await check("Board");
    assert.equal(await page.locator(".raceBoard svg").count(), 0);
    const plot = await page.locator(".raceMap canvas").boundingBox();
    const zoom = await page.locator(".raceMap .zoom").boundingBox();
    assert.ok(zoom.y >= plot.y + plot.height - 1);
    assert.ok(zoom.x + zoom.width <= plot.x + plot.width + 1);
    assert.equal(await page.locator(".raceCourse").count(), 0);
    if (width === 1340) {
      const canvas = page.locator(".raceMap canvas[data-physics=settled]");
      await canvas.waitFor({ timeout: 12000 });
      await page.locator(".choices button").first().hover();
      await page.waitForTimeout(250);
      const alpha = await canvas.evaluate(
        (el) => el.getContext("2d").getImageData(1, 1, 1, 1).data[3],
      );
      assert.equal(alpha, 0, "Hover should keep the canvas background clear");
      await page.screenshot({ path: "/tmp/hover.png" });
    }
    for (let n = 1; n <= distance; n++) {
      if (n < distance) await button("Hint").click();
      await page.locator(".choices .primary").click();
      if (n < distance) {
        assert.equal(await page.locator(".distanceMeter .earned").count(), n);
        assert.equal(
          await page.locator(".raceTrail li").count(),
          Math.min(4, n + 1),
        );
        if (n === 1)
          await page.screenshot({ path: "/tmp/firsthop" + width + ".png" });
      }
    }
    await page.getByRole("heading", { name: "Perfect route!" }).waitFor();
    await page.getByText(/With hints/).waitFor();
    await check("Result");
    await button("Retry").click();
    await button("Give up").click();
    await button("New race").click();
    await button("Games").click();
    assert.equal(await page.locator(".gameOption").count(), 2);
    await button("Middle Ground").click();
    await button("Play Middle Ground").click();
    await page.locator(".mgChoices").waitFor();
    await button("Games").click();
    await button("Speedrun").click();
    await button("Start race").waitFor();
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
}
