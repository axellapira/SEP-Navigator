import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1340, 390, 320]) {
    const mobile = width < 760;
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("https://plato.stanford.edu/**", (r) =>
      r.fulfill({ contentType: "text/html", body: "<p>Article</p>" }),
    );
    page.setDefaultTimeout(5000);
    const button = (name, root = page) =>
      root.getByRole("button", { name, exact: true });
    const active = page.locator(".readingWindow.focused");
    const visible = page.locator(".readingWindow:visible");
    const tasks = page.locator(".tasks button");
    const base = process.env.PREVIEW || "http://127.0.0.1:4173/";
    await page.goto(base + "#atlas");
    for (let i = 1; i <= 3; i++) {
      await button(mobile ? "Random entry" : "Surprise me").click();
      await page
        .locator(".tasks button")
        .nth(i - 1)
        .waitFor();
    }
    assert.equal(await visible.count(), mobile ? 1 : 3);
    await page.screenshot({ path: "/tmp/windows" + width + ".png" });
    await button("Notes", active).click();
    await active.locator("textarea").fill("Window three");
    await tasks.first().click();
    await button("Minimize", active).click();
    assert.equal(await visible.count(), mobile ? 1 : 2);
    assert.equal(await tasks.count(), 3);
    await button("Restore all").click();
    assert.equal(await visible.count(), mobile ? 1 : 3);
    await button("Minimize all").click();
    await page.waitForFunction(() => history.state.atlas.selected === null);
    assert.equal(await visible.count(), 0);
    await button(mobile ? "Desk" : "Reading desk").click();
    await tasks.last().click();
    assert.equal(await active.locator("textarea").inputValue(), "Window three");
    assert.equal(await visible.count(), mobile ? 1 : 3);
    if (!mobile) {
      await button("Reading desk").click();
      await page.waitForFunction(() => history.state.atlas.selected === null);
      assert.equal(await visible.count(), 0);
      await button("Reading desk").click();
      assert.equal(await visible.count(), 3);
    }
    await button("Close article", active).click();
    assert.equal(await tasks.count(), 2);
    await button("Close all articles").click();
    assert.equal(await page.locator(".readingWindow").count(), 0);
    await page.locator('canvas[data-count="1746"]').waitFor();
    const search = page.getByLabel("Find an article", { exact: true });
    await search.fill("Certainty");
    await search.press("Enter");
    await button("Zoom into ideas").click();
    await page
      .locator(".mapDetail .row")
      .filter({ hasText: "Epistemology" })
      .first()
      .waitFor();
    await button("Show citations").click();
    await page.getByText("9 connected entries").waitFor();
    await button("Speedrun").click();
    for (const mode of ["Sprint", "Expert", "Blind", "Custom", "Daily"]) {
      await button(mode).click();
      assert.equal(await button(mode).getAttribute("aria-pressed"), "true");
      assert.ok(await button("Start race").isEnabled());
      assert.ok((await page.locator(".course span").count()) > 1);
    }
    await button("Start race").click();
    await button("Hint +15s").click();
    await page.locator(".choices .primary").first().click();
    await page.locator(".distanceMeter .earned").first().waitFor();
    await button("Give up").click();
    await button("Retry").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      width,
      "windows, group controls similarity navigation and racing passed",
    );
    await page.close();
  }
} finally {
  await browser.close();
}
