// Row order is checked against the corpus manifest during the static build.
export function decode(bytes, count) {
  const dimensions = bytes.byteLength / (count * 2);
  if (![192, 3072].includes(dimensions))
    throw Error("Incorrect semantic index size");
  const input = new DataView(bytes);
  return Array.from({ length: count }, (_, i) => {
    const v = new Float32Array(dimensions);
    let sum = 0;
    for (let k = 0; k < dimensions; k++) {
      const n = input.getInt16(2 * (i * dimensions + k), true);
      v[k] = n;
      sum += n * n;
    }
    const norm = Math.sqrt(sum);
    if (!norm) throw Error("Empty article vector");
    for (let k = 0; k < dimensions; k++) v[k] /= norm;
    return v;
  });
}
export function cosine(a, b) {
  let value = 0;
  for (let i = 0; i < a.length; i++) value += a[i] * b[i];
  return Math.max(-1, Math.min(1, value));
}
export function direction(vectors, ids, adj) {
  const center = new Float64Array(vectors[0].length);
  let layer = new Map(ids.map((i) => [i, 1]));
  for (let step = 0; step <= (adj ? 2 : 0); step++) {
    const next = new Map();
    for (const [i, w] of layer) {
      const v = vectors[i];
      for (let k = 0; k < v.length; k++) center[k] += w * v[k];
      if (adj && step < 2)
        for (const j of adj[i])
          next.set(j, (next.get(j) || 0) + (w * 0.6) / adj[i].size);
    }
    layer = next;
  }
  const norm = Math.hypot(...center);
  if (!norm) throw Error("Empty article selection");
  const unit = center.map((w) => w / norm);
  return vectors.map((v) => cosine(v, unit));
}
// Equal scores share a coordinate, including ties at zero.
export function ranks(values) {
  const sorted = values.map((_, i) => i).sort((a, b) => values[a] - values[b]);
  const result = new Array(values.length);
  for (let i = 0, j; i < sorted.length; i = j) {
    j = i + 1;
    while (j < sorted.length && values[sorted[i]] === values[sorted[j]]) j++;
    const rank = (i + j - 1) / 2 / Math.max(1, values.length - 1);
    for (let k = i; k < j; k++) result[sorted[k]] = rank;
  }
  return result;
}
