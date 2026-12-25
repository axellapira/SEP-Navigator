import { similarity } from "./similarity.mjs";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createField } from "../src/physics.mjs";
const raw = JSON.parse(readFileSync("data.json", "utf8"));
const categories = [],
  nodes = [],
  index = new Map();
for (const [c, cat] of raw.hierarchy.children.entries()) {
  categories.push(cat.name.trim());
  for (const sub of cat.children)
    for (const a of sub.children) {
      if (
        index.has(a.id) ||
        a.article_url !== "https://plato.stanford.edu/archives/win2021" + a.id
      )
        throw Error(a.id);
      index.set(a.id, nodes.length);
      nodes.push({
        id: a.id,
        name: a.name.trim(),
        author: a.author.trim(),
        words: a.word_count,
        topic: sub.name.trim(),
        c,
        incoming: 0,
      });
    }
}
const edges = raw.links.map((l) => {
  const a = index.get(l.source),
    b = index.get(l.target);
  if (a == null || b == null) throw Error("Broken link");
  nodes[b].incoming++;
  return [a, b];
});
// Warm start only. Live positions are owned by the worker.
const points = nodes.map((_, id) => ({ id }));
createField(points, edges).tick(180);
nodes.forEach(
  (n, i) => (n.pos = [Math.round(points[i].x), Math.round(points[i].y)]),
);
mkdirSync("public", { recursive: true });
writeFileSync(
  "public/atlas.json",
  JSON.stringify({ categories, nodes, edges }),
);
console.log(nodes.length, "articles,", edges.length, "links");
const { rows, layouts, sha256 } = similarity({ nodes, edges });
if (sha256) {
  const terms = JSON.parse(readFileSync("public/terms/manifest.json", "utf8"));
  if (
    terms.sha256 !== sha256 ||
    terms.articles !== nodes.length ||
    terms.terms !== 100000 ||
    terms.size !== 64
  )
    throw Error("Regenerate the word scores with scripts/term_scores.py");
  const metadata = JSON.parse(readFileSync("public/pca/manifest.json", "utf8"));
  if (
    metadata.sha256 !== sha256 ||
    metadata.count !== nodes.length - 1 ||
    metadata.terms !== 100000
  )
    throw Error("Regenerate the component pages with scripts/components.py");
}
writeFileSync("public/ideas-3d.json", JSON.stringify(rows));
writeFileSync("public/layouts.json", JSON.stringify(layouts));
