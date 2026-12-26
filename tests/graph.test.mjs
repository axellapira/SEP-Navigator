import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { graph, random, challenge, neighbourCounts } from "../src/graph.mjs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const data = JSON.parse(readFileSync("public/atlas.json")),
  g = graph(data);
test("all original links and article IDs survive encoding", () => {
  const original = JSON.parse(readFileSync("data.json"));
  assert.equal(g.ids.size, 1746);
  assert.deepEqual(
    data.edges.map(([a, b]) => [data.nodes[a].id, data.nodes[b].id]),
    original.links.map((l) => [l.source, l.target]),
  );
  assert.ok(
    data.nodes.every((n) => n.pos.length === 2 && n.pos.every(Number.isFinite)),
  );
  assert.equal(g.search("rene descartes")[0], g.ids.get("/entries/descartes/"));
});
test("shortest routes traverse links in either direction and respect filters", () => {
  const fixture = graph({
    nodes: data.nodes.slice(0, 6),
    edges: [
      [0, 1],
      [2, 1],
      [0, 3],
      [3, 4],
      [4, 2],
    ],
  });
  assert.deepEqual(fixture.path(0, 2), [0, 1, 2]);
  assert.deepEqual(
    fixture.path(0, 2, (i) => i !== 1),
    [0, 3, 4, 2],
  );
  assert.deepEqual(fixture.path(0, 5), []);
  assert.deepEqual(fixture.common(0, 2), [1]);
});
test("seeded challenges are reproducible and playable", () => {
  const pool = data.nodes.map((_, i) => i);
  for (let seed = 20500; seed < 20530; seed++) {
    const pick = () => challenge(pool, g.path, 4, random(seed));
    const route = pick();
    assert.ok(route.length >= 5);
    assert.deepEqual(route, pick());
    assert.ok(route.slice(1).every((v, i) => g.adj[v].has(route[i])));
  }
});
test("local MCP server answers all tools and rejects unknown IDs", async () => {
  const client = new Client({ name: "smoke", version: "1" });
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: ["mcp.mjs"] }),
  );
  try {
    const run = async (name, args) => {
      const r = await client.callTool({ name, arguments: args });
      assert.ok(!r.isError, r.content[0].text);
      return JSON.parse(r.content[0].text);
    };
    const { entries } = await run("search_entries", { query: "Plato" });
    const pair = { from: entries[0].id, to: "/entries/kant/" };
    assert.equal(pair.from, "/entries/plato/");
    const left = [pair.from, "/entries/aristotle/"],
      right = [pair.to, "/entries/hume/"],
      assigned = [...left, ...right];
    const shared = await run("bridge_reading_lists", { left, right });
    assert.ok(shared.total >= 3);
    for (const { entry, left: a, right: b } of shared.bridges) {
      assert.ok(a.length && b.length);
      for (const { seed, citedBySeed, citesSeed } of [...a, ...b]) {
        const i = g.ids.get(seed),
          j = g.ids.get(entry.id);
        assert.equal(citedBySeed, g.out[i].has(j));
        assert.equal(citesSeed, g.out[j].has(i));
      }
    }
    const plan = await run("plan_study_session", { assigned, minutes: 30 });
    assert.ok(plan.estimatedMinutes > 0 && plan.estimatedMinutes <= 30);
    assert.equal(plan.uncovered.length, 0);
    const exclude = plan.plan.map((x) => x.entry.id);
    const second = await run("plan_study_session", {
      assigned,
      minutes: 30,
      exclude,
    });
    assert.ok(second.plan.every((x) => !exclude.includes(x.entry.id)));
    const audit = await run("audit_reading_list", { entries: assigned });
    assert.equal(audit.groups.flat().length + audit.isolated.length, 4);
    assert.ok(
      audit.links.every(({ from, to }) =>
        g.out[g.ids.get(from)].has(g.ids.get(to)),
      ),
    );

    assert.ok((await run("reading_path", pair)).path.length > 1);
    assert.ok((await run("citations", { id: pair.from })).total > 0);
    assert.ok((await run("compare_entries", pair)).total > 0);
    assert.ok(
      (
        await client.callTool({
          name: "citations",
          arguments: { id: "invalid" },
        })
      ).isError,
    );
  } finally {
    await client.close();
  }
});
import { lightningRound } from "../src/graph.mjs";
test("lightning has one real connection per question", () => {
  const popular = data.nodes.flatMap((n, i) => (n.incoming >= 10 ? [i] : []));
  const pool = popular.filter((i) =>
    [...g.adj[i]].some((j) => popular.includes(j)),
  );
  for (let seed = 0; seed < 2000; seed++) {
    const { answer, source, choices } = lightningRound(g, pool, random(seed));
    assert.equal(new Set(choices).size, 3);
    assert.deepEqual(
      choices.filter((i) => g.adj[source].has(i)),
      [answer],
    );
  }
});

import { createField, createPull } from "../src/physics.mjs";
test("a released article drifts and pulls its subgroup into a new layout", () => {
  const nodes = data.nodes.flatMap((n, id) =>
    n.topic === "Latin American and Iberian Philosophy"
      ? [{ id, x: n.pos[0] * 0.08, y: n.pos[1] * 0.08 }]
      : [],
  );
  const ids = new Set(nodes.map((n) => n.id));
  const edges = data.edges.filter(([a, b]) => ids.has(a) && ids.has(b));
  const field = createField(nodes, edges).alphaDecay(0.041).tick(170);
  const pull = createPull(field, nodes, edges);
  const node = nodes.find(
    (n) => data.nodes[n.id].name === "Latin American Feminism",
  );
  const scale = 2;
  const start = node.x;
  const others = nodes.filter((n) => n !== node);
  const before = others.map((n) => n.x);
  for (let i = 1; i <= 12; i++) {
    pull.move(node, start - i * 10, node.y, scale);
    field.tick();
  }
  assert.ok(others.some((n, i) => n.x < before[i] - 3));
  const drop = node.x;
  pull.release();
  assert.ok(nodes.every((n) => n.fx == null && n.fy == null));
  for (let i = 0; i < 130; i++) {
    const { x, y } = node;
    field.tick();
    assert.ok(
      Math.hypot(node.x - x, node.y - y) * scale < 8,
      "no single-frame snap",
    );
  }
  assert.ok(Math.abs(node.x - drop) * scale > 5);
  assert.ok(Math.abs(node.x - start) * scale > 5);
  assert.ok(others.some((n, i) => Math.abs(n.x - before[i]) * scale > 5));
  assert.ok(field.alpha() < field.alphaMin());
});
test("Free Will links to Blame and Blame links to Forgiveness", () => {
  const [start, via, end] = ["Free Will", "Blame", "Forgiveness"].map(
    (title) => g.search(title, 1)[0],
  );
  assert.ok(g.out[start].has(via));
  assert.ok(g.out[via].has(end));
});

test("Logic scope counts only visible neighbours and keeps outside links", () => {
  const c = data.categories.indexOf("Philosophy of Logic");
  const active = new Set(data.nodes.flatMap((n, i) => (n.c === c ? [i] : [])));
  const isolated = [...active].filter(
    (i) => neighbourCounts(g.adj, active, i).inside === 0,
  );
  assert.equal(isolated.length, 4);
  const certainty = g.ids.get("/entries/certainty/");
  assert.deepEqual(neighbourCounts(g.adj, active, certainty), {
    inside: 0,
    outside: 9,
  });
});
test("similarity projection covers the archive and links distinct neighbours", () => {
  const map = JSON.parse(readFileSync("public/ideas-3d.json"));
  assert.equal(map.length, data.nodes.length);
  map.forEach(([x, y, z, ...links], i) => {
    assert.ok(
      [x, y, z].every((n) => Number.isInteger(n) && n >= 0 && n <= 10000),
    );
    assert.ok(links.length && links.every((j) => j !== i && data.nodes[j]));
  });
  assert.ok(
    map[g.ids.get("/entries/certainty/")]
      .slice(3)
      .includes(g.ids.get("/entries/epistemology/")),
  );
});
import { vectorIndex, cosineAxis } from "../src/vectors.mjs";
test("cosine axes use normalized topic centroids and optional context", () => {
  const vectors = [new Map([["a", 1]]), new Map([["b", 1]])];
  const adj = [new Set([1]), new Set([0])];
  assert.deepEqual(cosineAxis(vectors, adj, [0]), [1, 0]);
  for (const v of cosineAxis(vectors, adj, [0, 1]))
    assert.ok(Math.abs(v - Math.SQRT1_2) < 1e-10);
  assert.ok(cosineAxis(vectors, adj, [0], true)[1] > 0);
  const love = g.ids.get("/entries/love/");
  const scores = cosineAxis(vectorIndex(data.nodes, g).vectors, g.adj, [love]);
  assert.ok(Math.abs(scores[love] - 1) < 1e-10);
  assert.ok(scores.every((v) => v >= 0 && v <= 1));
});

import { parseDirection, projectDirection } from "../src/vectors.mjs";
test("custom directions support signed sparse or dense weights, validate dimensions and normalize", () => {
  const features = ["a", "b"],
    vectors = features.map((k) => new Map([[k, 1]]));
  for (const source of ['{"a":3,"b":-4}', "[3,-4]"]) {
    assert.deepEqual(
      projectDirection(vectors, parseDirection(source, features)),
      [0.6, -0.8],
    );
  }
  for (const source of [
    "[]",
    "[0,0]",
    '{"bad":2}',
    '{"b":"2"}',
    "[1,1e999]",
    "null",
    "bad",
  ])
    assert.throws(() => parseDirection(source, features));
});

import { decode, direction, cosine, ranks } from "../src/semantic.mjs";
test("every semantic vector comes from article text and matches its slug", () => {
  const sources = JSON.parse(readFileSync("scripts/sources.json"));
  const vectors = decode(
    Uint8Array.from(readFileSync("public/semantic.bin")).buffer,
    data.nodes.length,
  );
  assert.equal(sources.length, vectors.length);
  sources.forEach(([id, words], i) => {
    assert.equal(id, data.nodes[i].id);
    assert.ok(words >= 300);
    assert.ok(Math.abs(cosine(vectors[i], vectors[i]) - 1) < 1e-6);
  });
  const truth = g.ids.get("/entries/truth/");
  const scores = direction(vectors, [truth], null);
  assert.equal(scores.filter((s) => s === 0).length, 0);
  const correspondence = scores[g.ids.get("/entries/truth-correspondence/")];
  assert.ok(scores.filter((s) => s > correspondence).length < 30);
  assert.deepEqual(ranks([5, 2, 2, 1]), [1, 0.5, 0.5, 0]);
  const rows = JSON.parse(readFileSync("public/ideas-3d.json"));
  const closest = rows[truth].slice(3);
  assert.deepEqual(
    closest,
    scores
      .map((_, i) => i)
      .filter((i) => i !== truth)
      .sort((a, b) => scores[b] - scores[a])
      .slice(0, 13),
  );
});

test("3072-dimensional maps use the last coordinate for scoring and reject partial files", () => {
  const raw = new Int16Array(3 * 3072);
  raw[0] = raw[3072] = raw[6143] = raw[9215] = 1000;
  const vectors = decode(raw.buffer, 3);
  assert.equal(vectors[0].length, 3072);
  const scores = direction(vectors, [2], null);
  assert.equal(scores[0], 0);
  assert.ok(Math.abs(scores[1] - Math.SQRT1_2) < 1e-6);
  assert.equal(scores[2], 1);
  assert.throws(() => decode(raw.buffer.slice(2), 3), /index size/);
});
