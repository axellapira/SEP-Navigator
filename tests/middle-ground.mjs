import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1340, 390, 320, 820]) {
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      isMobile: width < 600,
      hasTouch: width < 600,
    });
    page.setDefaultTimeout(6000);
    await page.clock.setFixedTime(new Date("2026-12-26T14:00:00Z"));
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text) => {
            window.shared = text;
          },
        },
      });
    });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const shot = async (label) => {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: "/tmp/mg" + label + width + ".png" });
      assert.ok(
        await page
          .locator(".surface:visible, .cover")
          .first()
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        label + " overflow " + width,
      );
    };
    await page.goto(process.env.PREVIEW || "http://127.0.0.1:4173/");
    await page.locator(".sitemap").waitFor();
    await page.waitForTimeout(650);
    await shot("Home");
    await page
      .locator(".sitemap")
      .getByRole("button", { name: "Middle Ground" })
      .click();
    await page.locator(".mgChoices").waitFor();
    assert.equal(new URL(page.url()).hash, "#middle-ground");
    await shot("Start");
    for (let i = 0; i < 5; i++) {
      await page
        .getByText("Round " + (i + 1) + " of 5", { exact: true })
        .waitFor();
      const choices = page.locator(".mgChoices button");
      assert.equal(await choices.count(), 4);
      if (width < 600) await choices.nth((i + 1) % 4).tap();
      else await page.keyboard.press("abcd"[(i + 1) % 4]);
      await page.locator(".mgRight").waitFor();
      const scores = await page.locator(".mgChoices small").allTextContents();
      const distance = (x) => Number(x.match(/([0-9.]+)%$/)[1]);
      assert.equal(
        distance(await page.locator(".mgRight small").innerText()),
        Math.min(...scores.map(distance)),
      );
      if (i === 0) {
        assert.match(
          await page.locator(".mgPrompt").innerText(),
          /Correct!.*1/,
        );
        assert.equal(await page.locator(".mgHit").count(), 1);
        assert.equal(await page.locator(".mgWrong").count(), 0);
      }
      if (i === 1) {
        assert.match(await page.locator(".mgPrompt").innerText(), /Not quite/);
        assert.equal(await page.locator(".mgWrong").count(), 1);
        assert.equal(await page.locator(".mgHit").count(), 0);
        await shot("Miss");
        await page.locator(".middleGround summary").click();
        assert.equal(await page.locator(".middleGround tbody tr").count(), 4);
        await shot("Math");
        await page.locator(".middleGround summary").click();
      }
      if (!i) {
        await shot("Reveal");
        await page.reload();
        await page.locator(".mgRight").waitFor();
        assert.deepEqual(
          await page.locator(".mgChoices small").allTextContents(),
          scores,
        );
        await button("Switch theme").click();
        await page.waitForTimeout(250);
        await shot("Dark");
        await page.route("https://plato.stanford.edu/**", (r) =>
          r.fulfill({ contentType: "text/html", body: "<p>Test article</p>" }),
        );
        await button("Read article").click();
        await page.locator(".readingWindow.focused").waitFor();
        await button("Close article").click();
        await page.locator(".mgRight").waitFor();
      }
      if (i < 4) await button("Next pair").click();
    }
    await button("Share score").click();
    await button("Copied").waitFor();
    assert.match(
      await page.evaluate(() => window.shared),
      /\/5  [■□]( [■□]){4}/,
    );
    await shot("End");
    await button("Play five more").click();
    await page.getByText("Practice", { exact: true }).waitFor();
    await page.reload();
    await button("Share score").waitFor();
    await button("Speedrun").click();
    await page
      .locator(".otherRace")
      .getByRole("button", { name: "Middle Ground" })
      .click();
    await button("Share score").waitFor();
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width, "passed");
  }
} finally {
  await browser.close();
}
