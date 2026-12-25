import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { decode, cosine } from "../src/semantic.mjs";
import { UMAP } from "umap-js";
import { random } from "../src/graph.mjs";

export function similarity(data, indexPath = "public/semantic.bin") {
  const sources = JSON.parse(readFileSync("scripts/sources.json", "utf8"));
  if (
    sources.length !== data.nodes.length ||
    sources.some(([id, count], i) => data.nodes[i].id !== id || count < 300)
  )
    throw Error("Rebuild the full-text index for this archive");
  const bytes = readFileSync(indexPath);
  if (bytes.length === data.nodes.length * 3072 * 2) {
    const projection = JSON.parse(
      readFileSync("scripts/projection.json", "utf8"),
    );
    if (
      projection.sha256 !== createHash("sha256").update(bytes).digest("hex") ||
      projection.rows.length !== data.nodes.length
    )
      throw Error(
        "Run scripts/project.py on the new neural index before building",
      );
    for (const name of ["UMAP", "PCA"]) {
      const layout = projection.layouts?.[name];
      if (
        layout?.length !== data.nodes.length ||
        layout.some(
          (point) => point.length !== 3 || !point.every(Number.isFinite),
        )
      )
        throw Error("Missing or invalid projection: " + name);
    }
    return projection;
  }
  const vectors = decode(Uint8Array.from(bytes).buffer, data.nodes.length);
  const count = 14,
    indices = [],
    distances = [];
  // Cosine is symmetric. Reuse scores when building the longer neural index.
  const matrix = vectors.map(() => new Float64Array(vectors.length));
  const related = vectors.map((v, i) => {
    for (let j = i + 1; j < vectors.length; j++) {
      matrix[j][i] = matrix[i][j] = cosine(v, vectors[j]);
    }
    const scores = Array.from(matrix[i]);
    const near = scores
      .map((_, j) => j)
      .filter((j) => j !== i)
      .sort((a, b) => scores[b] - scores[a] || a - b)
      .slice(0, count - 1);
    const ids = [i, ...near],
      costs = [0, ...near.map((j) => 1 - scores[j])];
    indices.push(ids);
    distances.push(costs);
    return near;
  });
  const projection = new UMAP({
    nNeighbors: count,
    nComponents: 3,
    minDist: 0.18,
    nEpochs: 240,
    random: random(2021),
  });
  projection.setPrecomputedKNN(indices, distances);
  const xyz = projection.fit(vectors.map((_, i) => [i]));
  const scale = [0, 1, 2].map((k) => {
    const axis = xyz.map((p) => p[k]),
      min = Math.min(...axis),
      span = Math.max(...axis) - min;
    return (v) => Math.round((10000 * (v - min)) / span);
  });
  const rows = xyz.map(([x, y, z], i) => [
    scale[0](x),
    scale[1](y),
    scale[2](z),
    ...related[i],
  ]);
  return { rows, layouts: {} };
}
