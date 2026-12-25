import { createField, createPull } from "./physics.mjs";

let field,
  nodes,
  pull,
  dragged = false,
  interactive = false,
  revision = 0,
  waiting = false,
  paused = false,
  timer,
  reduce = false;
function wake() {
  if (!paused && !waiting && !timer) timer = setTimeout(tick, 0);
}
function tick() {
  timer = undefined;
  if (paused) return;
  const start = performance.now();
  let ticks = 0;
  do {
    field.tick();
    ticks++;
  } while (
    !dragged &&
    field.alpha() > field.alphaMin() &&
    (reduce || (!interactive && ticks < 4 && performance.now() - start < 11))
  );
  const positions = new Float32Array(nodes.length * 2);
  nodes.forEach((n, i) => {
    positions[i * 2] = n.x;
    positions[i * 2 + 1] = n.y;
  });
  waiting = true;
  const done = !dragged && field.alpha() <= field.alphaMin();
  self.postMessage({ positions, done, revision }, [positions.buffer]);
}
self.onmessage = ({ data: m }) => {
  switch (m.type) {
    case "init":
      nodes = m.nodes;
      field = createField(nodes, m.edges)
        .alpha(m.warm ? 0.18 : 1)
        .alphaDecay(0.041);
      pull = createPull(field, nodes, m.edges);
      reduce = m.reduce;
      // The restored coordinates are already on screen. Wait for interaction.
      if (m.restored) {
        field.alpha(0);
        return;
      }
      break;
    case "frame":
      waiting = false;
      if (!dragged && field.alpha() <= field.alphaMin()) return;
      break;
    case "pause":
      paused = m.value;
      break;
    case "drag":
      interactive = dragged = true;
      revision = m.revision;
      pull.move(nodes[m.index], m.x, m.y, m.scale);
      break;
    case "release":
      dragged = false;
      pull.release();
      break;
    case "restart":
      interactive = false;
      field.force("speedLimit", null);
      field.force("center").strength(1);
      field.alpha(1);
      break;
  }
  wake();
};
