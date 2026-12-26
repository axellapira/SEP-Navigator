export const archive = "https://plato.stanford.edu/archives/win2021";
export const normalize = (s) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
export function graph({ nodes, edges }) {
  const ids = new Map(nodes.map((n, i) => [n.id, i]));
  const adj = nodes.map(() => new Set()),
    out = nodes.map(() => new Set()),
    incoming = nodes.map(() => new Set());
  for (const [a, b] of edges) {
    out[a].add(b);
    incoming[b].add(a);
    if (a !== b) {
      adj[a].add(b);
      adj[b].add(a);
    }
  }
  const titles = nodes.map((n) => normalize(n.name));
  const haystack = nodes.map((n, i) =>
    [titles[i], normalize(n.author), normalize(n.topic)].join(" "),
  );
  function search(q, limit = 20) {
    q = normalize(q);
    const hits = [];
    haystack.forEach((s, i) => {
      if (s.includes(q)) hits.push(i);
    });
    const score = (i) =>
      titles[i] === q
        ? 4
        : titles[i].startsWith(q)
          ? 3
          : titles[i].includes(q)
            ? 2
            : 1;
    return hits
      .sort(
        (a, b) => score(b) - score(a) || nodes[b].incoming - nodes[a].incoming,
      )
      .slice(0, limit);
  }
  function path(a, b, allowed = (_i) => true, links = adj) {
    if (!nodes[a] || !nodes[b]) return [];
    const prev = new Int32Array(nodes.length).fill(-1),
      queue = [a];
    prev[a] = a;
    for (let k = 0; k < queue.length; k++) {
      const u = queue[k];
      if (u === b) {
        const route = [b];
        while (b !== a) route.push((b = prev[b]));
        return route.reverse();
      }
      for (const v of links[u])
        if (prev[v] < 0 && (v === b || allowed(v))) {
          prev[v] = u;
          queue.push(v);
        }
    }
    return [];
  }
  const common = (a, b) =>
    [...adj[a]]
      .filter((i) => adj[b].has(i))
      .sort((i, j) => nodes[j].incoming - nodes[i].incoming);
  return { ids, adj, out, incoming, path, common, search };
}
// Count neighbours once even when the two entries cite each other.
export function neighbourCounts(adj, active, i) {
  let inside = 0;
  for (const j of adj[i]) if (active.has(j)) inside++;
  return { inside, outside: adj[i].size - inside };
}
export function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function challenge(pool, path, min, rand = Math.random) {
  if (pool.length < 2) return [];
  const pick = () => pool[Math.floor(rand() * pool.length)];
  let best = [];
  for (let i = 0; i < 80; i++) {
    const route = path(pick(), pick());
    if (route.length > min && route.length <= min + 2) return route;
    if (
      route.length > 1 &&
      (!best.length ||
        Math.abs(route.length - 1 - min) < Math.abs(best.length - 1 - min))
    )
      best = route;
  }
  return best;
}
