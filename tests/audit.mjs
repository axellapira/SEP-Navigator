import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const [width, height] of [
    [1340, 830],
    [320, 640],
    [844, 390],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: width < 900,
      isMobile: width < 900,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(4500);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const field = (name) => page.getByLabel(name, { exact: true });
    const click = (name) => button(name).click();
    const read = async () => {
      await page.locator(".readingWindow.focused").waitFor();
      await click("Close article");
    };
    await page.goto(
      (process.env.PREVIEW || "http://127.0.0.1:4173/") + "#discover",
    );
    await page.locator(".atlasMeaning canvas").waitFor();
    assert.ok(page.url().endsWith("#atlas"));
    assert.equal(await button("Discover").count(), 0);
    await click("Switch theme");
    assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
    await click("About and help");
    const modal = page.getByRole("dialog");
    await modal.waitFor();
    assert.ok(
      await modal.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 &&
          el.offsetHeight <= innerHeight,
      ),
    );
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      modal.getByText("Export", { exact: true }).click(),
    ]);
    assert.equal(file.suggestedFilename(), "sep-navigator.json");
    await click("Close");
    await page.keyboard.press("Control+k");
    await field("Search").fill("xyzqzzx");
    await field("Search").press("Enter");
    await field("Search").fill("Plato");
    await field("Search").press("ArrowDown");
    await field("Search").press("Enter");
    await read();
    await click("Games");
    await click("Speedrun");
    await page.locator(".raceSetup").waitFor();
    assert.ok(page.url().endsWith("#games"));
    await page.goBack();
    await page.locator(".atlasMeaning canvas").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      width,
      "redirect, help, backup, search, speedrun and back passed",
    );
    await page.close();
  }
} finally {
  await browser.close();
}
