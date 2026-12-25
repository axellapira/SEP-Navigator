import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const errors = [];
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const [width, height] of [
    [1340, 820],
    [390, 844],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: width < 500,
      isMobile: width < 500,
      deviceScaleFactor: width < 500 ? 2 : 1,
    });
    page.setDefaultTimeout(4500);
    page.on("pageerror", (e) => {
      console.error(e);
      errors.push(e);
    });
    page.on("console", (m) => {
      if (m.type() === "error") console.error(m.text());
    });
    await page.addInitScript(() =>
      localStorage.setItem("sep-read-v1", JSON.stringify(["/entries/kant/"])),
    );
    await page.goto(process.env.PREVIEW || "http://127.0.0.1:5173/");
    await page.getByRole("button", { name: "Open the atlas" }).waitFor();
    await page.waitForTimeout(1500);
    await page.screenshot({
      path: "/tmp/sephome" + width + ".png",
      scale: "css",
    });
    const sculpture = page.locator(".depth-image__canvas");
    await sculpture.waitFor();
    {
      const box = await sculpture.boundingBox();
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      if (width < 500) {
        const session = await page.context().newCDPSession(page);
        for (const [type, touchPoints] of [
          ["touchStart", [{ x, y }]],
          ["touchMove", [{ x: x + 70, y }]],
          ["touchEnd", []],
        ])
          await session.send("Input.dispatchTouchEvent", { type, touchPoints });
      } else {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 70, y, { steps: 4 });
        await page.mouse.up();
      }
      await page.getByRole("button", { name: "Pause Game of Life" }).click();
      await page.getByRole("button", { name: "Play Game of Life" }).click();
    }
    await page.getByRole("button", { name: "Open the atlas" }).click();
    await page
      .getByRole("button", { name: "Connections", exact: true })
      .click();
    await page.waitForSelector(".atlas canvas");
    assert.equal(await page.locator(".splitPane").count(), 2);
    assert.equal(
      await page.locator(".atlas .switch, .atlas [aria-label^=Expand]").count(),
      0,
    );
    const sub = page.getByLabel("Filter by subgroup");
    await sub.selectOption({ label: "Philosophy of Mind" });
    const expected = await page.evaluate(
      async () =>
        (await (await fetch("./atlas.json")).json()).nodes.filter(
          (n) => n.topic === "Philosophy of Mind",
        ).length,
    );
    await page
      .locator('.splitGraph canvas[data-count="' + expected + '"]')
      .waitFor();
    await page.waitForTimeout(900);
    await page.screenshot({
      path: "/tmp/sepsub" + width + ".png",
      scale: "css",
    });
    await page.getByRole("button", { name: "Reset filters" }).click();
    await page.waitForTimeout(200);
    if (width < 500) {
      const touch = (type, touchPoints) =>
        sessionTouch.send("Input.dispatchTouchEvent", { type, touchPoints });
      const sessionTouch = await page.context().newCDPSession(page);
      await touch("touchStart", [
        { x: 100, y: 520 },
        { x: 240, y: 520 },
      ]);
      await touch("touchMove", [
        { x: 50, y: 520 },
        { x: 290, y: 520 },
      ]);
      await touch("touchEnd", []);
      await page.waitForTimeout(200);
      await buttonFit();
      async function buttonFit() {
        await page.getByRole("button", { name: "Fit graph" }).click();
      }
    }
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: "/tmp/sep" + width + ".png", scale: "css" });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const click = async (name) => button(name).click();
    const screenshot = async (name) =>
      page.screenshot({ path: "/tmp/sep" + name + width + ".png" });
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const frames = await page.evaluate(async () => {
      const c = document.querySelector(".splitGraph canvas");
      const frames = [];
      let last = performance.now();
      for (let i = 0; i < 65; i++) {
        c.dispatchEvent(
          new WheelEvent("wheel", {
            clientX: innerWidth / 2,
            clientY: innerHeight / 2,
            deltaY: -13,
          }),
        );
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        frames.push(now - last);
        last = now;
      }
      return frames.slice(5).sort((a, b) => a - b);
    });
    console.log(
      width,
      "4x CPU slowdown, wheel RAF median, p95 (ms)",
      frames[30],
      frames[56],
    );
    await session.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await click("Fit graph");
    if (width > 760) {
      const box = await page.locator(".atlas canvas").boundingBox();
      let x = box.width / 2,
        y = box.height / 2;
      for (let n = 0; n < 24; n++) {
        x = box.width / 2 + Math.cos(n) * n * 3;
        y = box.height / 2 + Math.sin(n) * n * 3;
        await page.mouse.move(box.x + x, box.y + y);
        if (await page.locator(".tip").isVisible()) break;
      }
      await page.waitForSelector(".tip");
      await page.mouse.down();
      await page.mouse.move(box.x + x - 100, box.y + y + 60, { steps: 8 });
      assert.ok(
        await page.locator(".atlas canvas").getAttribute("data-dragging"),
      );
      await screenshot("drag");
      await page.mouse.up();
      await page.waitForSelector('canvas[data-physics="settled"]', {
        timeout: 12000,
      });
      assert.equal(await page.locator(".readingWindow:visible").count(), 0);
      const divider = page.getByRole("separator", { name: "Resize panes" });
      await divider.press("ArrowRight");
      assert.equal(await divider.getAttribute("aria-valuenow"), "41");
      await divider.press("ArrowLeft");
      await page.locator(".treeName").filter({ hasText: "History" }).click();
      await page.getByRole("button", { name: "Thinker", exact: true }).click();
      await page.locator('.splitGraph canvas[data-count="476"]').waitFor();
      await click("Back one level");
      await page.locator('.splitGraph canvas[data-count="599"]').waitFor();
      await page.waitForSelector(".splitGraph canvas");
      await page.waitForTimeout(850);
      await screenshot("split");
      await click("Reset filters");
    }
    await click("Search entries");
    await page.getByLabel("Search", { exact: true }).fill("Plato");
    await page.keyboard.press("Enter");
    await page.waitForSelector(".sheet");
    await click("Save entry");
    await page.waitForTimeout(1100);
    console.log(
      "Reader",
      page
        .frames()
        .map((f) => f.url())
        .slice(1, 3),
    );
    await screenshot("reader");
    if (width > 760) {
      await click("Pin for comparison");
      await click("Search entries");
      await page.getByLabel("Search", { exact: true }).fill("Immanuel Kant");
      await page.keyboard.press("Enter");
      await page
        .locator(".readingWindow.focused")
        .getByText("Immanuel Kant", { exact: true })
        .first()
        .waitFor();
      await page.waitForTimeout(1200);
      assert.equal(await page.locator(".readingWindow:visible").count(), 2);
      await screenshot("pair");
      await page
        .locator(".readingWindow.focused")
        .getByRole("button", { name: "Close article" })
        .click();
      await click("Pin for comparison");
    }
    await click("Minimize");
    await click(width > 760 ? "Reading desk" : "Desk");
    await click("Notes");
    await page.locator("textarea").fill("Test note");
    await screenshot("article");
    await click("Local graph");
    await click("Reset filters");
    await click("Speedrun");
    await page.waitForSelector(".raceSetup h1");
    await screenshot("game");
    await click("Start race");
    for (let i = 0; i < 9; i++) {
      await page.locator(".choices").waitFor();
      if (i === 0) {
        await page.waitForSelector(".raceMap canvas");
        await page.waitForTimeout(1000);
        await page.screenshot({
          path: "/tmp/seprace" + width + ".png",
          scale: "css",
        });
      }
      if (await button("Hint +15s").isEnabled()) await click("Hint +15s");
      await page.locator(".choices .primary").first().click();
      if (await button("Retry").count()) break;
    }
    await button("Retry").waitFor();
    await screenshot("won");
    await click("New race");
    await click("Lightning · 60-second citation quiz");
    await click("Start 60 seconds");
    await page.locator("section .btn:visible").first().click();
    await click("Exit");
    await click("Blind");
    await click("Start race");
    await page.locator(".choices button").first().click();
    await click("Give up");
    await click("Atlas");
    await click("Switch theme");
    await page.waitForTimeout(350);
    await screenshot("light");
    await page.reload();
    await click("Search entries");
    await page.getByText("Bookmarks").waitFor();
    await page
      .getByRole("button", { name: /Plato Thinker/ })
      .first()
      .click();
    await click("Notes");
    assert.equal(await page.locator("textarea").inputValue(), "Test note");
    await click("Close article");
    await page.goto(
      (process.env.PREVIEW || "http://127.0.0.1:5173/") +
        "?race=/entries/plato/,/entries/kant/",
    );
    await button("Start race").waitFor();
    assert.equal(
      await page.getByLabel("Start", { exact: true }).inputValue(),
      "Plato",
    );
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
    await page.close();
  }
  const low = await browser.newPage({
    viewport: { width: 360, height: 740 },
    reducedMotion: "reduce",
  });
  await low.addInitScript(() =>
    Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 2 }),
  );
  await low.goto(process.env.PREVIEW || "http://127.0.0.1:5173/");
  await low.getByRole("button", { name: "Play Game of Life" }).waitFor();
  assert.equal(await low.locator(".depth-image__canvas").count(), 0);
  await low.getByRole("button", { name: "Open the atlas" }).click();
  await low.getByRole("button", { name: "Random entry" }).click();
  await low.waitForSelector(".sheet");
  await low.getByRole("button", { name: "Close article" }).click();
  await low.waitForSelector(".atlasMeaning canvas");
  await low.goBack();
  await low.getByRole("button", { name: "Play Game of Life" }).waitFor();
  await low.close();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
