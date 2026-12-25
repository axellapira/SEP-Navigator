import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1340, 390, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 840 },
      isMobile: width < 700,
      hasTouch: width < 700,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.goto(
      (process.env.PREVIEW || "http://127.0.0.1:4173/") + "#atlas",
    );
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    const canvas = page.locator(".mapPlot canvas");
    await canvas.waitFor();
    const snapshot = () =>
      canvas.evaluate(async (el) => {
        await new Promise(requestAnimationFrame);
        return el.toDataURL();
      });
    await canvas.scrollIntoViewIfNeeded();
    const before = await snapshot();
    const box = await canvas.boundingBox();
    const x = box.x + box.width * 0.45,
      y = box.y + box.height * 0.55;
    if (width < 700) {
      const session = await page.context().newCDPSession(page);
      for (const [type, touchPoints] of [
        ["touchStart", [{ x, y }]],
        ["touchMove", [{ x: x + 72, y: y - 32 }]],
        ["touchEnd", []],
      ])
        await session.send("Input.dispatchTouchEvent", { type, touchPoints });
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 72, y - 32, { steps: 6 });
      await page.mouse.up();
    }
    assert.notEqual(before, await snapshot());
    assert.equal(
      await page.getByLabel("Find an article", { exact: true }).inputValue(),
      "Plato",
    );
    await click("Reset idea map");
    assert.equal(before, await snapshot());
    await canvas.press("ArrowLeft");
    assert.notEqual(before, await snapshot());
    await click("Orbit map");
    await page.waitForTimeout(200);
    await click("Pause orbit");
    await click("Compare axes");
    const label = (name) => page.getByLabel(name, { exact: true });
    const output = page.locator(".cosines");
    const choose = async (name, q) => {
      await label(name).click();
      await label(name).fill(q);
      await label(name).press("Enter");
    };
    await page.locator(".mapDetail .row").first().waitFor();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(400);
    await page
      .locator(".mapBody")
      .screenshot({ path: "/tmp/cloud" + width + ".png" });
    assert.match(
      await canvas.getAttribute("aria-label"),
      /Truth, Evidence, Belief/,
    );
    assert.equal(await label("X axis").inputValue(), "Truth");
    await label("Space by percentile rank").uncheck();
    await label("Example triples").selectOption("1");
    assert.equal(await label("X axis").inputValue(), "Logic");
    assert.equal(await label("Y axis").inputValue(), "Love");
    await output.waitFor();
    await choose("Find an article", "Love");
    await output.waitFor();
    assert.match(await output.innerText(), /Love 0.3926/i);
    await click("Swap axes");
    await output.waitFor();
    assert.match(await output.innerText(), /Love 0.3926/i);
    await choose("Y axis", "Plato");
    assert.equal(await label("Y axis").inputValue(), "Plato");
    await choose("Z axis", "Love");
    await output.waitFor();
    assert.match(await output.innerText(), /Love 0.3926/i);
    await choose("X axis", "welfarist");
    await output.waitFor();
    assert.match(
      await page.locator(".mapDetail .row").first().innerText(),
      /Normative Economics and Economic Justice/,
    );
    await click("Next matches");
    assert.match(await page.locator(".termPages").innerText(), /11–20/);
    await choose("X axis", "game-theoretic models");
    await output.waitFor();
    assert.match(
      await page.locator(".mapDetail .row").first().innerText(),
      /Game Theory/,
    );
    await label("X axis").click();
    await label("X axis").fill("Love");
    await page
      .locator(".axisMenu button")
      .filter({ hasText: /LoveArticle/i })
      .first()
      .click();
    await output.waitFor();
    assert.match(await output.innerText(), /Love 1.0000/i);
    await label("Include nearby citations for articles and topics").check();
    await click("All three");
    await click("Zoom into ideas");
    for (let k = 0; k < 11; k++) {
      await label("Example triples").selectOption(String(k));
      assert.equal(
        await page.locator(".mapPlot canvas").getAttribute("data-count"),
        "1746",
      );
      assert.ok(
        await page
          .locator(".readingMap")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
    }
    await page.getByText("Custom projection vector", { exact: true }).click();
    await label("Custom axis").selectOption("2");
    await label("Vector weights").fill("{}");
    await click("Apply vector");
    await page.getByText(/nonzero vector/).waitFor();
    await label("Vector weights").fill('{"love":1,"justice":-1}');
    await label("Vector name").fill("Test direction");
    await click("Apply vector");
    assert.equal(await label("Z axis").inputValue(), "Test direction");
    await choose("Find an article", "Justice");
    await output.waitFor();
    assert.match(await output.innerText(), /Test direction -0/i);
    await click("Show citations");
    await page.locator(".atlas canvas").waitFor();
    await click("Meaning");
    await canvas.waitFor();
    assert.equal(await label("Z axis").inputValue(), "Test direction");
    await output.waitFor();
    assert.match(await output.innerText(), /Test direction -0/i);
    await click("Overview");
    assert.equal(await output.count(), 0);
    await choose("Compare with", "Justice");
    assert.match(await page.locator(".pairScore output").innerText(), /1.0000/);
    await choose("Compare with", "Plato");
    assert.match(await page.locator(".pairScore output").innerText(), /#/);
    assert.equal(
      await page.getByRole("button", { name: "Network", exact: true }).count(),
      0,
    );
    assert.equal(await label("Minimum similarity").count(), 0);
    await click("Expand map");
    await page.locator(".expandedMap").waitFor();
    assert.ok(await canvas.isVisible());
    await click("Exit expanded map");
    assert.deepEqual(errors, []);
    console.log(width, "axes passed");
    await page.close();
  }
} finally {
  await browser.close();
}
