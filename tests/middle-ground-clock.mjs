import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [320, 1340]) {
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.clock.install({ time: new Date("2026-12-26T12:00:00Z") });

    await page.goto(
      (process.env.PREVIEW || "http://127.0.0.1:4173/") +
        "#middle-ground-blend",
    );
    const timer = page.locator(".mgTimer");
    const next = page.getByText("Next pair", { exact: true });
    await timer.waitFor();
    await page.getByRole("button", { name: "About and help" }).click();
    await page.getByRole("dialog").waitFor();
    await page.clock.fastForward(40000);
    await page.keyboard.press("Escape");
    await timer.waitFor();
    await page.clock.fastForward(5000);
    const pausedAt = await timer.innerText();
    assert.match(pausedAt, /^0:2[345]$/);
    await timer.click();
    await page.clock.fastForward(45000);
    assert.equal(await timer.innerText(), "Untimed");
    await timer.click();
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        value: true,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.clock.fastForward(45000);
    assert.equal(await timer.innerText(), pausedAt);
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.clock.fastForward(30000);
    await next.waitFor();
    assert.match(
      await page.locator(".mgPrompt").innerText(),
      /Time’s up.*The Meaning of Life/s,
    );
    assert.equal(await page.locator(".mgWrong,.mgHit,.mgNear").count(), 0);
    assert.equal(await page.locator(".bridgeMap canvas").count(), 1);
    await page.reload();
    await next.click();
    assert.equal(await timer.innerText(), "0:30");
    await page.keyboard.press("b");
    await page.clock.fastForward(40000);
    assert.match(await page.locator(".mgPrompt").innerText(), /Correct/);
    await next.click();
    await timer.click();
    await page.reload();
    assert.equal(await timer.innerText(), "Untimed");
    assert.deepEqual(errors, []);
    console.log(width, "timer passed");
    await page.close();
  }
} finally {
  await browser.close();
}
