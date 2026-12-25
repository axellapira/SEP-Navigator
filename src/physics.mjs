import {
  forceX,
  forceY,
  forceCenter,
  forceLink,
  forceManyBody,
  forceSimulation,
} from "d3-force";

// D3 mutates nodes and link endpoints. Only the simulation owns these objects.
export function createField(nodes, edges) {
  const links = edges.map(([source, target]) => ({ source, target }));
  // A disconnected entry has no link to counter repulsion. Keep these
  // readable without imposing any anchors on the linked graph.
  const linked = new Set(edges.flat());
  const isolated = (d) => (linked.has(d.id) ? 0 : 0.07);
  return forceSimulation(nodes)
    .stop()
    .force("isolatedX", forceX(0).strength(isolated))
    .force("isolatedY", forceY(0).strength(isolated))
    .force(
      "link",
      forceLink(links)
        .id((d) => d.id)
        .distance(25),
    )
    .force("charge", forceManyBody().strength(-150))
    .force("center", forceCenter(0, 0));
}

// Spread the pull through actual links. A high-degree hub otherwise barely
// moves when a less-connected neighbour is dragged (D3's link bias).
export function createPull(field, nodes, edges) {
  const neighbours = new Map(nodes.map((n) => [n.id, new Set()]));
  for (const [a, b] of edges) {
    neighbours.get(a).add(b);
    neighbours.get(b).add(a);
  }
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let held,
    followers,
    scale = 1;
  function limitSpeed() {
    // Bound the spring recoil in CSS pixels, including at high zoom.
    const max = 8 / scale;
    for (const n of nodes) {
      const squared = n.vx * n.vx + n.vy * n.vy;
      if (squared > max * max) {
        const ratio = max / Math.sqrt(squared);
        n.vx *= ratio;
        n.vy *= ratio;
      }
    }
  }
  function release() {
    if (!held) return;
    held.fx = held.fy = null;
    held = null;
    field.alphaTarget(0);
  }
  function move(node, x, y, pixelsPerUnit) {
    if (node !== held) {
      release();
      held = node;
      followers = new Map();
      for (const id of neighbours.get(node.id)) {
        followers.set(byId.get(id), 0.22);
        for (const other of neighbours.get(id)) {
          if (other !== node.id && !followers.has(byId.get(other)))
            followers.set(byId.get(other), 0.055);
        }
      }
      field.force("center").strength(0.025);
      field.force("speedLimit", limitSpeed);
      field.alphaTarget(0.18).alpha(0.18);
    }
    scale = pixelsPerUnit;
    const dx = x - node.x,
      dy = y - node.y;
    for (const [n, weight] of followers) {
      n.vx += dx * weight;
      n.vy += dy * weight;
    }
    node.x = node.fx = x;
    node.y = node.fy = y;
    node.vx = node.vy = 0;
  }
  return { move, release };
}
