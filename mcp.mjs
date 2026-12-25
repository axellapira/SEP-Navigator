import { bridges, readingPlan } from "./src/study.mjs";
import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { graph, archive } from "./src/graph.mjs";
const data = JSON.parse(
  readFileSync(new URL("./public/atlas.json", import.meta.url)),
);
const g = graph(data);
const entry = (i) => {
  const { id, name, author, topic, words, c } = data.nodes[i];
  return {
    id,
    name,
    author,
    topic,
    words,
    discipline: data.categories[c],
    url: archive + id,
  };
};
const server = new McpServer({ name: "sep-navigator", version: "1.0.0" });
const id = z
  .string()
  .refine(
    (s) => g.ids.has(s),
    "Use the exact /entries/.../ ID from search_entries",
  )
  .transform((s) => g.ids.get(s));
const pair = { from: id, to: id };
const limit = z.number().int().min(1).max(50).default(10);
function tool(name, description, inputSchema, run) {
  server.registerTool(
    name,
    {
      description,
      inputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (inputs) => ({
      content: [
        {
          type: "text",
          text: JSON.stringify({
            source:
              "Stanford Encyclopedia of Philosophy, Winter 2021 snapshot. Metadata and links only.",
            ...run(inputs),
          }),
        },
      ],
    }),
  );
}
tool(
  "search_entries",
  "Search titles, topics and authors. Use returned IDs for other tools.",
  { query: z.string().min(1), limit },
  ({ query, limit }) => ({ entries: g.search(query, limit).map(entry) }),
);
tool(
  "citations",
  "Browse outgoing or incoming links for an entry.",
  {
    id,
    direction: z.enum(["outgoing", "incoming"]).default("outgoing"),
    limit,
    offset: z.number().int().nonnegative().default(0),
  },
  ({ id, direction, limit, offset }) => {
    const list = [...(direction === "outgoing" ? g.out : g.incoming)[id]];
    return {
      entry: entry(id),
      direction,
      total: list.length,
      entries: list.slice(offset, offset + limit).map(entry),
    };
  },
);
tool(
  "reading_path",
  "Shortest reading path following links in either direction. Empty if disconnected.",
  pair,
  ({ from, to }) => ({ path: g.path(from, to).map(entry) }),
);
tool(
  "compare_entries",
  "Find common neighbours across two entries. Links may run in either direction.",
  { ...pair, limit },
  ({ from, to, limit }) => {
    const shared = g.common(from, to);
    return {
      from: entry(from),
      to: entry(to),
      total: shared.length,
      shared: shared.slice(0, limit).map(entry),
    };
  },
);
const list = z
  .array(id)
  .min(1)
  .max(50)
  .transform((ids) => [...new Set(ids)]);
const evidence = (links) =>
  links.map((link) => ({ ...link, seed: data.nodes[link.seed].id }));
tool(
  "bridge_reading_lists",
  "Find entries directly linked to both sets of readings, excluding the input readings. Ranked by balanced coverage, then specificity. Return link direction as evidence. Use disjoint sets.",
  { left: list, right: list, limit },
  ({ left, right, limit }) => {
    if (left.some((i) => right.includes(i)))
      return { error: "Use non-overlapping lists" };
    const hits = bridges(g, left, right);
    return {
      total: hits.length,
      bridges: hits
        .slice(0, limit)
        .map((r) => ({
          entry: entry(r.i),
          left: evidence(r.left),
          right: evidence(r.right),
        })),
    };
  },
);
tool(
  "plan_study_session",
  "Suggest additional complete articles that link to as many assigned entries as possible under a reading-time budget. Greedy estimate using archived word counts. Exclude already-read IDs.",
  {
    assigned: list,
    minutes: z.number().int().min(1).max(1440),
    wordsPerMinute: z.number().int().min(30).max(800).default(180),
    exclude: z.array(id).max(2000).default([]),
  },
  ({ assigned, minutes, wordsPerMinute, exclude }) => {
    const r = readingPlan(data, g, assigned, minutes, wordsPerMinute, exclude);
    return {
      estimatedMinutes: r.minutes,
      wordsPerMinute,
      uncovered: r.uncovered.map(entry),
      plan: r.plan.map((v) => ({
        entry: entry(v.i),
        minutes: v.minutes,
        links: evidence(v.links),
      })),
    };
  },
);
tool(
  "audit_reading_list",
  "Check a proposed reading list for disconnected groups and entries with no links to the rest of the list. Return every directed link within it.",
  { entries: list },
  ({ entries }) => {
    const pending = new Set(entries),
      groups = [],
      isolated = [];
    while (pending.size) {
      const seed = pending.values().next().value;
      pending.delete(seed);
      const group = [seed];
      for (const i of group)
        for (const j of g.adj[i]) if (pending.delete(j)) group.push(j);
      if (group.length === 1) isolated.push(entry(seed));
      else groups.push(group.map(entry));
    }
    const links = entries.flatMap((i) =>
      entries
        .filter((j) => j !== i && g.out[i].has(j))
        .map((j) => ({ from: data.nodes[i].id, to: data.nodes[j].id })),
    );
    return { groups, isolated, links };
  },
);

await server.connect(new StdioServerTransport());
