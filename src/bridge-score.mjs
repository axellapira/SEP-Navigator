// Distance is expressed in units of half the clue separation.
// The generator verifies that the nearest article in the archive is offered.
/**
 * @param {[number, number, number[][]]} round
 * @param {number[][]} coords
 */
export function scoreBridge([a, b, choices], coords) {
  const midpoint = coords[a].map((v, k) => (v + coords[b][k]) / 2);
  const distance = (i) =>
    Math.hypot(...coords[i].map((v, k) => v - midpoint[k]));
  const radius = distance(a);
  const distances = choices.map(([id]) => distance(id) / radius);
  const best = Math.min(...distances);
  return choices.map(([id], i) => ({
    id,
    score: distances[i],
    points: distances[i] === best ? 1 : distances[i] - best <= 0.25 ? 0.5 : 0,
  }));
}
