import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [1340, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 820 } });
    p.setDefaultTimeout(6000);
    await p.goto(process.env.PREVIEW || "http://127.0.0.1:4173/");
    const guide = p.getByRole("link", { name: /Connect a research agent/ });
    await guide.hover();
    assert.equal(
      await guide.evaluate((link) => getComputedStyle(link).color),
      "rgb(255, 249, 239)",
    );
    const navLink = p
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "MCP" });
    assert.equal(
      await guide.getAttribute("href"),
      await navLink.getAttribute("href"),
    );
    await (width === 1340 ? navLink : guide).click();
    await p.getByRole("heading", { name: "Research with MCP" }).waitFor();
    await p.screenshot({ path: "/tmp/mcpguide" + width + ".png" });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    const file = "C:\\Research notes\\sep-navigator.cjs";
    await p.locator("#file").fill(file);
    await p.locator("summary").click();
    await p.locator("#texts").fill("/local/texts.json");
    const { mcpServers } = JSON.parse(await p.locator("#config").innerText());
    assert.deepEqual(mcpServers.sep.args, [
      file,
      "--texts",
      "/local/texts.json",
    ]);
    if (width === 1340) {
      const pending = p.waitForEvent("download");
      await p.locator(".download").click();
      const download = await pending;
      assert.equal(download.suggestedFilename(), "sep-navigator.cjs");
      assert.ok(
        readFileSync(await download.path()).equals(
          readFileSync("public/sep-navigator.cjs"),
        ),
      );
    }
    console.log(width, "guide passed");
    await p.close();
  }
} finally {
  await browser.close();
}
