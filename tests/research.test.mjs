import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { graph } from "../src/graph.mjs";
import { decode, direction } from "../src/semantic.mjs";

const data = JSON.parse(readFileSync("public/atlas.json"));
const g = graph(data);
const seed = "/entries/freewill/";
async function connect(t, ...args) {
  const client = new Client({ name: "research-test", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [resolve("public/sep-navigator.cjs"), ...args],
      cwd: tmpdir(),
    }),
  );
  t.after(() => client.close());
  return {
    client,
    run: async (name, params) => {
      const r = await client.callTool({ name, arguments: params });
      assert.ok(!r.isError, r.content[0].text);
      return JSON.parse(r.content[0].text);
    },
  };
}
test("Standalone download ranks the entire archive, distinguishes links and follows their direction", async (t) => {
  const { client, run } = await connect(t);
  const tools = (await client.listTools()).tools.map((t) => t.name);
  assert.equal(tools.length, 9);
  assert.ok(!tools.includes("read_entry"));
  const unlinked = await run("similar_entries", {
    entries: [seed],
    links: "unlinked",
  });
  assert.equal(unlinked.dimensions, 3072);
  assert.equal(unlinked.results[0].entry.name, "Abilities");
  for (const item of unlinked.results)
    assert.ok(!g.adj[g.ids.get(seed)].has(g.ids.get(item.entry.id)));
  const pair = { from: seed, to: unlinked.results[0].entry.id };
  const thread = await run("citation_thread", pair);
  assert.equal(thread.hops, 2);
  for (let i = 1; i < thread.path.length; i++)
    assert.ok(
      g.out[g.ids.get(thread.path[i - 1].id)].has(g.ids.get(thread.path[i].id)),
    );
  const entries = [seed, pair.to];
  const ids = entries.map((id) => g.ids.get(id));
  const scores = direction(
    decode(readFileSync("public/semantic.bin").buffer, data.nodes.length),
    ids,
  );
  const sorted = scores
    .map((_, i) => i)
    .filter((i) => !ids.includes(i) && ids.some((s) => g.adj[s].has(i)))
    .sort((a, b) => scores[b] - scores[a]);
  const linked = await run("similar_entries", {
    entries,
    links: "linked",
    offset: 2,
    limit: 4,
  });
  assert.deepEqual(
    linked.results.map((r) => r.entry.id),
    sorted.slice(2, 6).map((i) => data.nodes[i].id),
  );
  assert.ok(linked.results.every((r) => r.connections.length));
});
test("Opt-in text tools find literal matches, paginate and reject file paths", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "sep-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "test.json");
  const text = "One 🦉 example of a (literal) phrase.";
  writeFileSync(
    file,
    JSON.stringify(
      Object.fromEntries(
        data.nodes.map((n) => [
          n.id,
          { edition: "fixture", text: n.id === seed ? text : "no match" },
        ]),
      ),
    ),
  );
  const { client, run } = await connect(t, "--texts", file);
  const matches = await run("search_passages", { phrase: "(LITERAL)" });
  assert.equal(matches.total, 1);
  assert.equal(matches.results[0].entry.id, seed);
  const start = await run("read_entry", { id: seed, length: 5 });
  const rest = await run("read_entry", { id: seed, offset: start.nextOffset });
  assert.equal(start.passage + rest.passage, text);
  assert.equal(rest.nextOffset, null);
  assert.ok(
    (
      await client.callTool({
        name: "read_entry",
        arguments: { id: "../file" },
      })
    ).isError,
  );
});
