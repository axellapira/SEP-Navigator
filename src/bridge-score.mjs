/**
 * @param {[number, number, number[][]]} round
 * @param {number[][]} coords
 * @param {Set<number>[]} adj
 */
// The distances are measured in the saved 3D layout, never in screen pixels.
export function scoreBridge(round, coords, adj) {
  const [a, b, choices] = round;
  const midpoint = coords[a].map((v, k) => (v + coords[b][k]) / 2);
  const distance = (i) =>
    Math.hypot(...coords[i].map((v, k) => v - midpoint[k]));
  const radius = distance(a);
  const scores = choices.map(([id, meaning]) => {
    const d = distance(id);
    // A point at the midpoint scores 1. Either clue's distance scores 1/2.
    const map = d === 0 ? 1 : radius / (radius + d);
    const links = Number(adj[id].has(a)) + Number(adj[id].has(b));
    const score =
      Math.round(1000 * (0.7 * meaning + 0.2 * map + (0.1 * links) / 2)) / 1000;
    return { id, meaning, map, links, score };
  });
  const best = Math.max(...scores.map((s) => s.score));
  return scores.map((s) => ({
    ...s,
    points:
      s.score === best
        ? 1
        : Math.round((best - s.score) * 1000) <= 50
          ? 0.5
          : 0,
  }));
}
