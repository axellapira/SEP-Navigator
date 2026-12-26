import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { decode, direction, cosine } from "../src/semantic.mjs";

const { nodes } = JSON.parse(readFileSync("public/atlas.json"));
const vectors = decode(
  readFileSync("public/semantic.bin").buffer,
  nodes.length,
);
import { scoreBridge } from "../src/bridge-score.mjs";
const {
  layouts: { UMAP: coords },
} = JSON.parse(readFileSync("scripts/projection.json"));
const mapBank = JSON.parse(readFileSync("src/map-rounds.json"));
test("Distance includes depth and half credit uses a quarter of the half-span", () => {
  const results = scoreBridge(
    [0, 1, [[2], [3], [4], [5]]],
    [
      [0, 0, -2],
      [0, 0, 2],
      [0, 0, 0],
      [0, 0, 0.5],
      [0, 0, 0.51],
      [1, 1, 1],
    ],
  );
  assert.deepEqual(
    results.map((r) => r.points),
    [1, 0.5, 0, 0],
  );
});
test("Every 3D winner is globally nearest, balanced and among the five closest by meaning", () => {
  assert.equal(mapBank.length, 50);
  for (const [round, why] of mapBank) {
    const [a, b, choices] = round;
    assert.ok(why.length > 20);
    assert.equal(new Set([a, b, ...choices.map((c) => c[0])]).size, 6);
    const mid = coords[a].map((x, k) => (x + coords[b][k]) / 2);
    const distances = coords.map((c) =>
      Math.hypot(...c.map((x, k) => x - mid[k])),
    );
    const scores = scoreBridge(round, coords);
    const winners = scores.filter((r) => r.points === 1);
    assert.equal(winners.length, 1);
    const [{ id, score }] = winners;
    assert.equal(id, distances.indexOf(Math.min(...distances)));
    assert.ok(score < 0.68);
    const semantic = direction(vectors, [a, b]);
    assert.ok(
      semantic.filter((s, i) => i !== a && i !== b && s > semantic[id]).length <
        5,
    );
    const l = cosine(vectors[a], vectors[id]),
      r = cosine(vectors[b], vectors[id]);
    assert.ok(Math.min(l, r) > 0.59 && Math.abs(l - r) < 0.085);
    if (nodes[a].name === "Death")
      assert.equal(nodes[id].name, "The Meaning of Life");
  }
});
test("Each set alternates distances and ends beyond the archive median", () => {
  const squared = (a, b) =>
    coords[a].reduce((sum, x, k) => sum + (x - coords[b][k]) ** 2, 0);
  const n = coords.length;
  const spans = new Float64Array((n * (n - 1)) / 2);
  let index = 0;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++) spans[index++] = squared(a, b);
  spans.sort();
  const close = spans[Math.floor(0.14 * spans.length)];
  const far = spans[Math.floor(0.5 * spans.length)];
  for (const [i, [[a, b]]] of mapBank.entries()) {
    const span = squared(a, b);
    const slot = i % 5;
    if (slot === 0 || slot === 2) assert.ok(span < close);
    else {
      assert.ok(slot === 4 ? span > far : span >= close && span <= far);
      assert.ok(cosine(vectors[a], vectors[b]) < 0.59);
    }
  }
});
