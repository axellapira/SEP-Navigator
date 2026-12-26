import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1340, 390, 820, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      isMobile: width < 760,
      hasTouch: width < 760,
    });
    page.setDefaultTimeout(6000);
    await page.goto(process.env.PREVIEW || "http://127.0.0.1:4173/");
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    await click("Explore below");
    await page.waitForFunction(
      () =>
        document.querySelector(".questionSpread").getBoundingClientRect().top <
        4,
    );
    await page.waitForTimeout(1300);
    for (const name of ["questionSpread", "bookSpread", "finishSpread"]) {
      await page
        .locator("." + name)
        .screenshot({ path: "/tmp/" + name + width + ".png" });
    }
    const map = page.locator(".ideaPrint");
    await map.scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    const snapshot = () => map.evaluate((c) => c.toDataURL());
    const first = await snapshot();
    await page.waitForTimeout(260);
    assert.ok(first !== (await snapshot()), "Map should rotate");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForTimeout(200);
    const still = await snapshot();
    await page.waitForTimeout(300);
    assert.ok(still === (await snapshot()), "Respect reduced motion");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    assert.ok(
      await page
        .locator(".cover")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    await page.locator(".finishSpread").scrollIntoViewIfNeeded();
    const before = await page.locator(".cover").evaluate((el) => el.scrollTop);
    await click("Choose a game");
    await click("Speedrun");
    await page.locator(".raceSetup").waitFor();
    await page.goBack();
    await page.locator(".finishSpread").waitFor();
    assert.ok(
      Math.abs(
        before - (await page.locator(".cover").evaluate((el) => el.scrollTop)),
      ) < 4,
    );
    await click("Explore the map");
    await page.locator(".readingMap").waitFor();
    await page.goBack();
    const rows = page.locator("#questionTitle");
    await rows.first().waitFor();
    const editions = page.getByRole("group", { name: "Illustrated editions" });
    await editions.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1250);
    const time = editions.getByRole("button", { name: "Time", exact: true });
    if (width < 760) await time.tap();
    else await time.press("Enter");
    await page
      .locator(".focusName")
      .getByText("Time", { exact: true })
      .waitFor();
    await page.goBack();
    await rows.first().waitFor();
    const names = new Set();
    for (let i = 0; i < 12; i++) {
      const expected = [
        "Time",
        "Love",
        "Machine",
        "Identity",
        "Justice",
        "Beauty",
        "Free Will",
        "Democracy",
        "Death",
        "Friendship",
        "Privacy",
        "Meaning",
      ];
      assert.equal(
        await editions.getByRole("button").nth(2).getAttribute("aria-label"),
        expected[i],
      );
      for (const label of await rows.allInnerTexts()) names.add(label);
      await page.getByRole("button", { name: "Next question" }).click();
    }
    assert.equal(names.size, 12);
    assert.ok(
      await page
        .locator(".questionIndex")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    await click("Previous question");
    assert.equal(await rows.innerText(), "Is a happy life enough?");
    for (let i = 0; i < 3; i++) await click("Next question");
    assert.equal(await rows.innerText(), "Can a machine think?");
    await click("Explore The Turing Test in Atlas");
    await page
      .locator(".focusName")
      .getByText("The Turing Test", { exact: true })
      .waitFor();
    assert.equal(
      await page.getByLabel("Filter by subgroup").inputValue(),
      "Philosophy of Computer Science",
    );
    await page.goBack();
    await rows.first().waitFor();
    console.log(width, "questions and Atlas passed");
    await page.close();
  }
} finally {
  await browser.close();
}
