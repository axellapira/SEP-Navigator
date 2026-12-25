import { readFileSync } from "node:fs";
import { UMAP } from "umap-js";
import { random } from "../src/graph.mjs";

// Coordinates only. The Python pipeline supplies exact cosine neighbours.
const { indices, distances } = JSON.parse(readFileSync(0, "utf8"));
const projection = new UMAP({
  nNeighbors: indices[0].length,
  nComponents: 3,
  minDist: 0.18,
  nEpochs: 240,
  random: random(2021),
});
projection.setPrecomputedKNN(indices, distances);
console.log(JSON.stringify(projection.fit(indices.map((_, i) => [i]))));
