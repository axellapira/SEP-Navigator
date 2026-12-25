// Compare identical reference pairs and neighbourhood retention across indices.
// These examples are diagnostic only, not an annotated relevance dataset.
import { readFileSync } from "node:fs";
import { decode, cosine } from "../src/semantic.mjs";
import { similarity } from "./similarity.mjs";
const atlas = JSON.parse(readFileSync("public/atlas.json", "utf8"));
const ids = new Map(atlas.nodes.map((n, i) => [n.id.split("/")[2], i]));
const pairs = [
  ["truth", "truth-correspondence"],
  ["plato", "socrates"],
  ["freewill", "moral-responsibility"],
  ["justice", "justice-distributive"],
  ["mind-identity", "dualism"],
  ["kant", "kant-moral"],
  ["time", "time-travel"],
  ["consciousness", "qualia"],
  ["knowledge-analysis", "epistemology"],
  ["love", "friendship"],
  ["democracy", "voting"],
  ["art-definition", "aesthetic-concept"],
];
function evaluate(path, map) {
  const vectors = decode(Uint8Array.from(readFileSync(path)).buffer, ids.size);
  const ranks = pairs.map(([a, b]) => {
    const i = ids.get(a),
      j = ids.get(b),
      target = cosine(vectors[i], vectors[j]);
    return (
      1 +
      vectors.reduce(
        (n, v, k) => n + Number(k !== i && cosine(v, vectors[i]) > target),
        0,
      )
    );
  });
  let retained = 0;
  for (const [i, row] of map.entries()) {
    const spatial = map.map(([x, y, z], j) => ({
      j,
      d:
        j === i
          ? Infinity
          : (x - row[0]) ** 2 + (y - row[1]) ** 2 + (z - row[2]) ** 2,
    }));
    const neighbours = new Set(row.slice(3, 13));
    retained += spatial
      .sort((a, b) => a.d - b.d)
      .slice(0, 10)
      .filter((p) => neighbours.has(p.j)).length;
  }
  console.log(path, {
    dimensions: vectors[0].length,
    pairsInTop10: ranks.filter((r) => r <= 10).length,
    outOf: pairs.length,
    top10RetainedIn3D: ((100 * retained) / (10 * map.length)).toFixed(1) + "%",
  });
  return ranks;
}
const current = evaluate(
  "public/semantic.bin",
  JSON.parse(readFileSync("public/ideas-3d.json", "utf8")),
);
const path = process.argv[2];
if (path) {
  const candidate = evaluate(path, similarity(atlas, path).rows);
  console.table(
    pairs.map(([a, b], k) => ({
      from: a,
      to: b,
      current: current[k],
      candidate: candidate[k],
    })),
  );
}
