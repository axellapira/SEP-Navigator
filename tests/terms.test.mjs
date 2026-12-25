import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";

test("word search pages cover the vocabulary in article order", () => {
  const terms = JSON.parse(readFileSync("public/terms/index.json"));
  const { nodes } = JSON.parse(readFileSync("public/atlas.json"));
  assert.equal(new Set(terms.map((t) => t.toLowerCase())).size, 100000);
  for (let i = 0; i < terms.length; i += 64) {
    assert.equal(
      statSync("public/terms/" + i / 64 + ".bin").size,
      Math.min(64, terms.length - i) * 2 * nodes.length,
    );
  }
  for (const [term, expected] of [
    ["Love", "Love"],
    ["welfarist", "Normative Economics and Economic Justice"],
    ["game-theoretic models", "Game Theory"],
  ]) {
    const i = terms.indexOf(term);
    const data = readFileSync("public/terms/" + Math.floor(i / 64) + ".bin");
    const row = nodes.map((_, j) =>
      data.readInt16LE(2 * ((i % 64) * nodes.length + j)),
    );
    assert.equal(nodes[row.indexOf(Math.max(...row))].name, expected);
  }
});
