// Each candidate carries the actual edge(s) that justify its inclusion.
export function connections(g, i, seeds) {
  return seeds
    .filter((s) => s !== i && g.adj[s].has(i))
    .map((s) => ({
      seed: s,
      citedBySeed: g.out[s].has(i),
      citesSeed: g.out[i].has(s),
    }));
}
export function bridges(g, left, right) {
  const excluded = new Set([...left, ...right]);
  const candidates = new Set(left.flatMap((s) => [...g.adj[s]]));
  return [...candidates]
    .filter((i) => !excluded.has(i))
    .map((i) => {
      const a = connections(g, i, left),
        b = connections(g, i, right);
      return { i, left: a, right: b };
    })
    .filter((r) => r.left.length && r.right.length)
    .sort(
      (a, b) =>
        Math.min(b.left.length, b.right.length) -
          Math.min(a.left.length, a.right.length) ||
        b.left.length + b.right.length - a.left.length - a.right.length ||
        g.adj[a.i].size - g.adj[b.i].size,
    );
}
export function readingPlan(data, g, seeds, budget, wpm = 180, exclude = []) {
  const skip = new Set([...seeds, ...exclude]),
    uncovered = new Set(seeds);
  const options = [...new Set(seeds.flatMap((s) => [...g.adj[s]]))]
    .filter((i) => !skip.has(i))
    .map((i) => {
      const words = Number(data.nodes[i].words.replaceAll(",", ""));
      return {
        i,
        minutes: Math.ceil(words / wpm),
        links: connections(g, i, seeds),
      };
    })
    .filter((x) => Number.isFinite(x.minutes) && x.minutes > 0);
  const plan = [];
  let remaining = budget;
  // Greedy set cover. Prioritize new topics, then lower reading time.
  while (uncovered.size) {
    const gain = (x) => x.links.filter((l) => uncovered.has(l.seed)).length;
    const best = options
      .filter((x) => x.minutes <= remaining && gain(x))
      .sort((a, b) => gain(b) - gain(a) || a.minutes - b.minutes)[0];
    if (!best) break;
    plan.push(best);
    remaining -= best.minutes;
    best.links.forEach((l) => uncovered.delete(l.seed));
  }
  return { plan, minutes: budget - remaining, uncovered: [...uncovered] };
}
