import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1340, 390, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 860 },
      isMobile: width < 700,
      hasTouch: width < 700,
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      (process.env.PREVIEW || "http://127.0.0.1:4173/") + "#atlas",
    );
    const map = page.locator(".atlasMeaning .readingMap");
    const canvas = map.locator('canvas[data-count="1746"]');
    await canvas.waitFor();
    const score = await map.locator(".pairScore output").innerText();
    const button = (name) => map.getByRole("button", { name, exact: true });
    const snapshot = () => canvas.evaluate((el) => el.toDataURL());
    assert.equal(await button("UMAP").getAttribute("aria-pressed"), "true");
    const frames = new Set();
    for (const name of ["t-SNE", "UMAP", "PCA"]) {
      await button(name).click();
      await page.waitForTimeout(650);
      assert.equal(await button(name).getAttribute("aria-pressed"), "true");
      assert.equal(await map.locator(".pairScore output").innerText(), score);
      assert.ok(
        await map.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      frames.add(await snapshot());
      await page.screenshot({ path: "/tmp/idea-" + name + width + ".png" });
    }
    assert.equal(frames.size, 3);
    assert.equal(await button("Force").count(), 0);
    const pc = (axis) => map.getByLabel(axis + " principal component");
    const pick = async (axis, n) => {
      await pc(axis).fill(String(n));
      await pc(axis).press("Enter");
      await map.locator(".pcPole").first().waitFor();
    };
    assert.equal(await map.locator(".pcPole").count(), 6);
    await button("Hide axes").click();
    assert.equal(await map.locator(".pcPole").count(), 0);
    await button("Edit axes").click();
    await button("All matches & scores").click();
    assert.equal(await map.locator(".pcPole em").count(), 48);
    await button("Hide matches").click();
    await pick("X", 1745);
    await pick("Y", 52);
    await pick("Z", 1730);
    assert.equal(await pc("X").inputValue(), "1745");
    assert.equal(await map.locator(".pairScore output").innerText(), score);
    await pick("Y", 1745);
    assert.equal(await pc("X").inputValue(), "52");
    await pick("X", 1746);
    assert.equal(await pc("X").inputValue(), "52");
    await button("Reset PCs").click();
    await map.locator(".pcPole").first().waitFor();
    assert.equal(await pc("X").inputValue(), "1");
    await button("Metaphysics").click();
    await page.waitForTimeout(100);
    assert.ok(!frames.has(await snapshot()));
    await button("UMAP").click();
    assert.equal(
      await button("Metaphysics").getAttribute("aria-pressed"),
      "true",
    );
    await button("Compare axes").click();
    await button("Overview").click();
    assert.equal(await button("UMAP").getAttribute("aria-pressed"), "true");
    assert.deepEqual(errors, []);
    console.log(width, "layouts passed");
    await page.close();
  }
} finally {
  await browser.close();
}
