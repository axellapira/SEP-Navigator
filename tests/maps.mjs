import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1340, 390, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      hasTouch: width < 600,
      isMobile: width < 600,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(6500);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const shot = async (key) => {
      await page.waitForTimeout(440);
      await page.screenshot({ path: "/tmp/reading-" + key + width + ".png" });
    };
    await page.route("https://plato.stanford.edu/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: route.request().url().includes("/next/")
          ? "Second page"
          : '<a href="/next/">Follow link</a>',
      }),
    );
    await page.goto(
      (process.env.PREVIEW || "http://127.0.0.1:4173/") + "#library",
    );
    await page
      .getByRole("button", { name: "Connections", exact: true })
      .click();
    await button("Philosophy of Logic").waitFor();
    await shot("atlas");
    await button("Philosophy of Logic").click();
    await button("4 outside only").click();
    await shot("outside");
    await page
      .locator(".outsideList button")
      .filter({ hasText: "Certainty" })
      .click();
    await page.getByText("0 in selection · 9 outside").waitFor();
    await page.locator('.splitGraph canvas[data-count="10"]').waitFor();
    await shot("certainty");
    await button("Back to atlas").click();
    await button("Logic").click();
    await page.getByRole("button", { name: /Browse .* articles/ }).click();
    await page.locator(".leafList .row").first().waitFor();
    await shot("logic");
    assert.ok(page.url().endsWith("#atlas"));
    assert.equal(await button("Library").count(), 0);
    const first = page.locator(".leafList .row").first();
    const title = await first.evaluate(
      (el) => el.querySelector("span").firstChild.textContent,
    );
    await first.click();
    await button("Read article").waitFor();
    assert.equal(await first.getAttribute("aria-current"), "true");
    assert.equal(await page.locator(".focusName").textContent(), title);
    await button("Read article").click();
    await button("Back to graph").waitFor();
    await shot("reader");
    await page.goBack();
    await button("Back to graph").waitFor({ state: "hidden" });
    assert.equal(await page.locator(".focusName").textContent(), title);
    await page.goForward();
    await button("Back to graph").click();
    await page.waitForFunction(() => history.state?.atlas?.selected === null);
    await page.goBack();
    await page
      .getByText("Logic", { exact: true })
      .filter({ visible: true })
      .first()
      .waitFor();
    assert.equal(
      await page.getByLabel("Filter by subgroup").inputValue(),
      "Logic",
    );
    assert.equal(await page.locator(".focusName").textContent(), "Logic");
    await page.goBack();
    await button("Logic").waitFor();
    assert.equal(
      await page.locator(".focusName").textContent(),
      "Philosophy of Logic",
    );
    await button("Logic").click();
    await page.getByRole("button", { name: /Browse .* articles/ }).click();
    await first.click();
    await button("Read article").click();
    const frame = page.frameLocator(".readingWindow.focused iframe");
    await frame.getByText("Follow link").click();
    await frame.getByText("Second page").waitFor();
    await button("Back to graph").click();
    await button("Back to graph").waitFor({ state: "hidden" });
    assert.equal(await page.locator(".focusName").textContent(), title);
    assert.equal(await first.getAttribute("aria-current"), "true");
    assert.deepEqual(errors, []);
    await page.close();
    console.log(
      width,
      "outside links, synchronized selection, reader and history passed",
    );
  }
} finally {
  await browser.close();
}
