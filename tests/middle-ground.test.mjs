import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { decode, direction, cosine } from "../src/semantic.mjs";
const rounds = JSON.parse(readFileSync("src/middle-ground.json"));
const { nodes } = JSON.parse(readFileSync("public/atlas.json"));
const vectors = decode(
  readFileSync("public/semantic.bin").buffer,
  nodes.length,
);
test("Middle Ground has 400 sets of five distinct pairs with accurate scores", () => {
  assert.equal(rounds.length, 2000);
  const pairs = new Set();
  for (const [a, b, choices] of rounds) {
    const pair = [a, b].sort((x, y) => x - y).join(",");
    assert(!pairs.has(pair));
    pairs.add(pair);
    assert.equal(choices.length, 4);
    assert.equal(new Set([a, b, ...choices.map((c) => c[0])]).size, 6);
    const scores = choices.map((c) => c[1]).sort((x, y) => y - x);
    assert.ok(scores[0] - scores[1] > 0.04);
    const scale = Math.sqrt(2 + 2 * cosine(vectors[a], vectors[b]));
    for (const [id, score, left, right] of choices) {
      const l = cosine(vectors[a], vectors[id]),
        r = cosine(vectors[b], vectors[id]);
      assert.ok(Math.abs(l - left) < 0.00051 && Math.abs(r - right) < 0.00051);
      assert.ok(Math.abs((l + r) / scale - score) < 0.00051);
    }
  }
});
test("Sample winners match the Atlas direction across the entire archive", () => {
  for (let i = 0; i < rounds.length; i += 199) {
    const [a, b, choices] = rounds[i];
    const scores = direction(vectors, [a, b]);
    scores[a] = scores[b] = -1;
    const winner = choices.reduce((x, y) => (x[1] > y[1] ? x : y));
    assert.equal(winner[0], scores.indexOf(Math.max(...scores)));
  }
});

import { scoreBridge } from "../src/bridge-score.mjs";
import { graph } from "../src/graph.mjs";
const { layouts } = JSON.parse(readFileSync("scripts/projection.json"));
const { adj } = graph(JSON.parse(readFileSync("public/atlas.json")));
test("Blend uses 3D distances, counts each clue once, and rounds before giving credit", () => {
  const coords = [
    [0, 0, -1],
    [0, 0, 1],
    [0, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
  ];
  const links = coords.map(() => new Set());
  links[3].add(0);
  links[3].add(1);
  links[4].add(0);
  const score = scoreBridge(
    [
      0,
      1,
      [
        [2, 0.8],
        [3, 0.8],
        [4, 0.8],
        [5, 0.8],
      ],
    ],
    coords,
    links,
  );
  assert.deepEqual(
    score.map((r) => r.score),
    [0.76, 0.76, 0.71, 0.66],
  );
  assert.deepEqual(
    score.map((r) => r.points),
    [1, 1, 0.5, 0],
  );
});
test("Every blend round has a winner and awards only the advertised credit", () => {
  for (const round of rounds) {
    const scores = scoreBridge(round, layouts.UMAP, adj);
    const best = Math.max(...scores.map((r) => r.score));
    assert.ok(best > 0 && best <= 1);
    for (const r of scores) {
      const gap = Math.round(1000 * (best - r.score));
      assert.equal(r.points, gap === 0 ? 1 : gap <= 50 ? 0.5 : 0);
    }
  }
});
