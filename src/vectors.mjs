import { normalize } from "./graph.mjs";
// One sparse vector per entry. Keep incoming and outgoing bibliographies
// separate, and discount terms and links that occur throughout the archive.
export function vectorIndex(nodes, g) {
  const N = nodes.length;
  const stop = new Set(
    "a an and as at by for from in into is of on or the to with philosophy philosophical".split(
      " ",
    ),
  );
  const postings = new Map();
  const vectors = nodes.map(({ name }, i) => {
    const v = new Map();
    for (const j of g.out[i]) v.set("out" + j, 1);
    for (const j of g.incoming[i]) v.set("in" + j, 1);
    for (const word of normalize(name).match(/[\p{L}\d]+/gu) ?? [])
      if (word.length > 1 && !stop.has(word)) v.set(word, 0.72);
    for (const key of v.keys()) {
      if (!postings.has(key)) postings.set(key, []);
      postings.get(key).push(i);
    }
    return v;
  });
  for (const v of vectors) {
    let sum = 0;
    for (const [k, w] of v) {
      const value = w * Math.log(1 + N / postings.get(k).length);
      sum += value * value;
      v.set(k, value);
    }
    for (const [k, w] of v) v.set(k, w / Math.sqrt(sum));
  }
  return { vectors, postings };
}

// The query is a unit vector too. A topic uses the centroid of its articles.
// Optionally spread a fraction of its weight across two citation hops.
export function cosineAxis(vectors, adj, seeds, context = false) {
  const weights = new Float64Array(vectors.length);
  let wave = new Map(seeds.map((i) => [i, 1]));
  for (let depth = 0; depth <= (context ? 2 : 0); depth++) {
    const next = new Map();
    for (const [i, w] of wave) {
      weights[i] += w;
      if (context && depth < 2)
        for (const j of adj[i])
          next.set(j, (next.get(j) ?? 0) + (0.6 * w) / adj[i].size);
    }
    wave = next;
  }
  const axis = new Map();
  weights.forEach((w, i) => {
    if (w)
      for (const [k, x] of vectors[i]) axis.set(k, (axis.get(k) ?? 0) + x * w);
  });
  let norm = 0;
  for (const v of axis.values()) norm += v * v;
  norm = Math.sqrt(norm);
  return vectors.map((v) => {
    let dot = 0;
    for (const [k, x] of v) dot += x * (axis.get(k) ?? 0);
    return norm ? Math.min(1, dot / norm) : 0;
  });
}

// Sparse custom directions use the same coordinates as the article vectors.
export function parseDirection(source, features) {
  let value;
  try {
    value = JSON.parse(source);
  } catch {
    throw Error("Enter a JSON object or array.");
  }
  if (Array.isArray(value)) {
    if (value.length !== features.length)
      throw Error("Expected " + features.length + " numbers in feature order.");
    value = Object.fromEntries(features.map((key, k) => [key, value[k]]));
  }
  if (!value || typeof value !== "object")
    throw Error("Enter a JSON object or array.");
  const valid = new Set(features),
    weights = new Map();
  let norm = 0;
  for (const [key, n] of Object.entries(value)) {
    if (!valid.has(key)) throw Error("Unknown feature: " + key.slice(0, 40));
    if (!Number.isFinite(n)) throw Error("Each weight must be a number.");
    if (n) weights.set(key, n);
    norm = Math.hypot(norm, n);
  }
  if (!norm || !Number.isFinite(norm))
    throw Error("Use a nonzero vector of finite length.");
  for (const [key, w] of weights) weights.set(key, w / norm);
  return weights;
}
export function projectDirection(vectors, weights) {
  return vectors.map((v) => {
    let dot = 0;
    for (const [key, n] of v) dot += n * (weights.get(key) ?? 0);
    return Math.max(-1, Math.min(1, dot));
  });
}
