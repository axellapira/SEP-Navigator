import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({ channel: "chrome" });
const url = process.env.PREVIEW || "http://127.0.0.1:4173/";
try {
  for (const width of [390, 1340]) {
    const reducedMotion = width === 390 ? "reduce" : "no-preference";
    const page = await browser.newPage({
      viewport: { width, height: 820 },
      reducedMotion,
    });
    page.setDefaultTimeout(7000);
    if (width === 390)
      await page.addInitScript(() => localStorage.setItem("sep-theme", "dark"));
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    await page.route("**/atlas.json", async (route) => {
      await gate;
      await route.continue();
    });
    await page.addInitScript(() => {
      window.entrances = [];
      document.addEventListener("animationstart", (event) => {
        if (event.animationName.startsWith("cover-"))
          window.entrances.push(event.animationName);
      });
    });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    const opening = page.getByRole("status", { name: "Loading SEP Navigator" });
    await opening.waitFor();
    assert.equal(
      await opening
        .locator("path")
        .first()
        .evaluate((el) => getComputedStyle(el).animationName),
      width === 390 ? "none" : "pulsar",
    );
    await page.screenshot({ path: "/tmp/intro" + width + ".png" });
    release();
    await page.getByRole("button", { name: "Open the atlas" }).waitFor();
    await page.locator("#opening").waitFor({ state: "detached" });
    if (width === 390) {
      assert.equal(await page.locator(".cover[data-entrance]").count(), 0);
      assert.deepEqual(await page.evaluate(() => window.entrances), []);
    } else {
      await page.waitForFunction(() =>
        ["rule", "rise", "type", "disc", "cells", "marble"].every((name) =>
          window.entrances.includes("cover-" + name),
        ),
      );
      await page.keyboard.press("Tab");
      await page.locator(".cover:not([data-entrance])").waitFor();
    }
    await page.close();
  }
  const page = await browser.newPage();
  await page.route("**/atlas.json", (r) => r.abort(), { times: 1 });
  await page.goto(url);
  await page.getByRole("button", { name: /Retry/ }).click({ timeout: 5000 });
  await page
    .getByRole("button", { name: "Open the atlas" })
    .waitFor({ timeout: 5000 });
  console.log("Opening, reduced motion, delayed archive and retry passed");
} finally {
  await browser.close();
}
