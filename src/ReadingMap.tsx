import { isWord, word, useTerms } from "./terms";
import { ComponentPanel, useComponents } from "./Components";
import { Axes, presets, seeds, title, type Direction } from "./Axes";
import { MapSkeleton } from "./MapSkeleton";
import IdeaCloud from "./IdeaCloud";
import { vectorIndex, projectDirection } from "./vectors.mjs";
import { cosine, decode, direction, ranks } from "./semantic.mjs";
import { useMemo, useEffect, useState } from "react";
import { ArrowUpRight, Expand, Shrink } from "lucide-react";
import {
  all,
  colors,
  ink,
  data,
  g,
  visit,
  useStore,
  toggle,
  save,
  focusEntry,
  set,
} from "./store";
import { Button, Picker } from "./ui";

const descriptions = {
  UMAP: "Traces clusters and bridges between nearby texts.",
  "t-SNE": "Keeps similar texts close, even across disciplines.",
  PCA: "Choose three components from PC 1 to PC 1,745.",
};
type Layout = keyof typeof descriptions;
type Index = {
  layouts: Partial<Record<Layout, number[][]>>;
  rows: number[][];
  vectors: Float32Array[];
};
function scoreLabel(x: number) {
  return x !== 0 && Math.abs(x) < 0.00005 ? x.toExponential(2) : x.toFixed(4);
}
type MapProps = { atlas: () => void; scope: number[] };
// Reuse the index across Atlas visits and retry failed downloads.
let sharedIndex: Promise<Index> | undefined;
let readyIndex: Index | null = null;
async function fetchIndex(): Promise<Index> {
  const get = async (path: string) => {
    const response = await fetch(path);
    if (!response.ok) throw Error(path);
    return response;
  };
  const [rows, layouts, bytes] = await Promise.all([
    get("./ideas-3d.json").then((r) => r.json()),
    get("./layouts.json").then((r) => r.json()),
    get("./semantic.bin").then((r) => r.arrayBuffer()),
  ]);
  if (rows.length !== data.nodes.length) throw Error("Archive mismatch");
  return { rows, layouts, vectors: decode(bytes, rows.length) };
}
export default function ReadingMap({ atlas, scope }: MapProps) {
  const [index, load] = useState<Index | null>(readyIndex),
    [error, fail] = useState(false);
  useEffect(() => {
    let live = true;
    const request = (sharedIndex ??= fetchIndex());
    request.then(
      (index) => {
        readyIndex = index;
        if (live) load(index);
      },
      () => {
        if (sharedIndex === request) sharedIndex = undefined;
        if (live) fail(true);
      },
    );
    return () => {
      live = false;
    };
  }, []);
  if (error) return <p>Similarity map unavailable. Reload to try again.</p>;
  if (!index) return <MapSkeleton />;
  return <Explorer {...index} atlas={atlas} scope={scope} />;
}
function Explorer({ rows, layouts, vectors, atlas, scope }: Index & MapProps) {
  const [view, mode] = useState(0),
    compare = view === 1;
  const [layout, setLayout] = useState<Layout>("UMAP");
  const [highlight, setHighlight] = useState<number | null>(null);
  const palette = useStore((s) => (s.p.theme === "dark" ? colors : ink));
  const isPCA = layout === "PCA" && !compare;
  const pcs = useComponents(isPCA);
  const pcAxes = isPCA ? pcs.last : null;
  const points = useMemo(() => {
    if (!pcAxes) return layouts[layout] ?? rows;
    const scale = 5000 / Math.max(...pcAxes.map((c) => c.unit * 32767));
    return rows.map((_, j) =>
      pcAxes.map((c) => 5000 + c.values[j] * c.unit * scale),
    );
  }, [pcAxes, layouts, layout, rows]);
  const [expanded, expand] = useState(false);
  const neural = vectors[0].length === 3072;
  const [values, change] = useState<Direction[]>(() =>
      neural ? presets[0].map(word) : presets[0],
    ),
    [context, toggleContext] = useState(false);
  const local = useStore((s) => s.local);
  const visible = scope;
  const active = useMemo(() => new Set(visible), [visible]);
  const candidate = local ?? g.ids.get("/entries/plato/");
  const i = active.has(candidate) ? candidate : visible[0];
  function choose(id: number) {
    if (active.has(id)) set({ local: id });
    else set({ local: id, cat: -1, topic: "" });
  }
  const [other, pair] = useState<number>(g.ids.get("/entries/aristotle/"));
  const terms = useTerms(compare && neural, values, rows.length);
  const [sortBy, sort] = useState(0);
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [sortBy, values, scope, context]);
  const [ranked, setRanked] = useState(true);
  const saved = useStore((s) => s.p.saved);
  useEffect(() => {
    if (!expanded) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") expand(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [expanded]);
  const legacy = useMemo(
    () => (compare ? vectorIndex(data.nodes, g) : null),
    [compare],
  );
  const features = useMemo(
    () =>
      legacy ? [...(legacy.postings.keys() as Iterable<string>)].sort() : [],
    [legacy],
  );
  const axes = useMemo(() => {
    if (!legacy || values.some((v) => isWord(v) && !terms.rows.has(v)))
      return null;
    const scores: number[][] = values.map((value) => {
      if (isWord(value)) return terms.rows.get(value)!;
      if (typeof value === "string")
        return direction(vectors, seeds(value), context ? g.adj : null);
      if (!value.semantic)
        return projectDirection(legacy.vectors, value.weights);
      const unit = Float64Array.from(
        { length: vectors[0].length },
        (_, k) => value.weights.get(String(k)) ?? 0,
      );
      return vectors.map((v) => cosine(v, unit));
    });
    const strength = all.map((j) =>
      scores.every((v) => v[j] > 0)
        ? 3 / scores.reduce((t, v) => t + 1 / v[j], 0)
        : 0,
    );
    return {
      scores,
      names: values.map(title),
      best: all
        .filter((j) => strength[j] > 0)
        .sort((a, b) => strength[b] - strength[a]),
    };
  }, [legacy, values, context, vectors, terms.rows]);
  const coords = useMemo(() => {
    const positions = axes?.scores.map((scores) =>
      ranked ? ranks(scores) : scores.map((v) => v / 2 + 0.5),
    );
    // Fit the selected neighbourhood with one common scale for all three axes.
    // Keep the original coordinates for the global map and concept comparisons.
    const bounds = [0, 1, 2].map((k) => {
      if (positions || visible === all) return [0, 10000];
      const axis = visible.map((j) => points[j][k]);
      return [Math.min(...axis), Math.max(...axis)];
    });
    const span = Math.max(1, ...bounds.map(([lo, hi]) => hi - lo));
    return points.map(
      (row, j) =>
        [0, 1, 2].map((k) =>
          positions
            ? positions[k][j] - 0.5
            : (row[k] - (bounds[k][0] + bounds[k][1]) / 2) / span,
        ) as [number, number, number],
    );
  }, [points, axes, ranked, visible]);
  const matches = useMemo(() => {
    if (!axes) return [];
    if (sortBy === 3) return axes.best.filter((j) => active.has(j));
    const values = axes.scores[sortBy];
    return [...visible].sort((a, b) => values[b] - values[a]);
  }, [axes, active, visible, sortBy]);
  const related = useMemo(() => {
    if (axes) return matches.slice(0, 5);
    if (visible === all) return rows[i].slice(3, 8);
    return visible
      .filter((j) => j !== i)
      .map((j) => ({ j, score: cosine(vectors[i], vectors[j]) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((x) => x.j);
  }, [rows, i, axes, matches, visible, vectors]);
  const article = data.nodes[i];
  const scores = (j: number) =>
    axes?.scores
      .map((s, k) => axes.names[k] + " " + scoreLabel(s[j]))
      .join(" · ");
  const similarity = cosine(vectors[i], vectors[other]);
  const rank = useMemo(
    () =>
      1 +
      vectors.reduce(
        (n, v, k) => n + Number(k !== i && cosine(vectors[i], v) > similarity),
        0,
      ),
    [vectors, i, similarity],
  );
  function openAtlas() {
    expand(false);
    focusEntry(i);
    atlas();
  }
  return (
    <section className={"readingMap" + (expanded ? " expandedMap" : "")}>
      <div className="mapTools">
        <div className="projectionTabs" role="group" aria-label="3D projection">
          {(Object.keys(descriptions) as Layout[])
            .filter((name) => layouts.UMAP || name === "UMAP")
            .map((name) => (
              <button
                key={name}
                title={descriptions[name]}
                aria-pressed={!compare && layout === name}
                onClick={() => {
                  mode(0);
                  setLayout(name);
                }}
              >
                {name}
              </button>
            ))}
          <button aria-pressed={compare} onClick={() => mode(1)}>
            Compare axes
          </button>
        </div>
        <div
          className="disciplineKey"
          role="group"
          aria-label="Highlight a discipline"
        >
          {data.categories.map((name, k) => (
            <button
              key={name}
              aria-label={name}
              title={name}
              aria-pressed={highlight === k}
              onClick={() => setHighlight(highlight === k ? null : k)}
            >
              <i style={{ background: palette[k] }} />
              <span>
                {["Metaphysics", "History", "Knowledge", "Ethics", "Logic"][
                  k
                ] ?? name}
              </span>
            </button>
          ))}
        </div>
        <button
          aria-label={expanded ? "Exit expanded map" : "Expand map"}
          onClick={() => expand(!expanded)}
        >
          {expanded ? <Shrink size={17} /> : <Expand size={17} />}
        </button>
      </div>
      {compare && (
        <p>
          {neural
            ? "Search 100,000 words and phrases. Pick a term to rank articles by its meaning, or compare three at once."
            : "Choose three reference concepts."}
        </p>
      )}
      {isPCA && <p>{descriptions.PCA}</p>}
      {compare && legacy && (
        <>
          {(!neural || terms.vocab) && (
            <Axes
              vocab={terms.vocab}
              values={values}
              change={(next) => {
                const k = next.findIndex((v, j) => v !== values[j]);
                if (k >= 0) sort(k);
                change(next);
              }}
              context={context}
              toggle={toggleContext}
              features={features}
              vectors={vectors}
            />
          )}
          <label className="rankMode">
            <input
              type="checkbox"
              checked={ranked}
              onChange={(e) => setRanked(e.target.checked)}
            />{" "}
            Space by percentile rank
          </label>
        </>
      )}
      {isPCA && <ComponentPanel state={pcs} count={rows.length - 1} />}
      {compare &&
        !axes &&
        (terms.failed ? (
          <p role="status">
            <button onClick={terms.retry}>
              Couldn’t load term scores. Retry
            </button>
          </p>
        ) : (
          <MapSkeleton tools={false} />
        ))}
      <div
        className="mapBody"
        hidden={compare && !axes}
        aria-busy={isPCA && !pcs.components}
      >
        <IdeaCloud
          coords={coords}
          pca={!!pcAxes}
          highlight={highlight}
          active={active}
          selected={i}
          choose={choose}
          related={related}
          names={axes?.names}
          other={compare || !active.has(other) ? undefined : other}
        />
        <div className="mapDetail">
          <Picker heading label="Find an article" i={i} choose={choose} />
          <small className="entryMeta">{article.author}</small>
          <small className="entryTopic">
            <i style={{ background: palette[article.c] }} />
            {article.topic}
          </small>
          {axes && <output className="cosines">{scores(i)}</output>}
          <div className="actions">
            <Button
              variant="default"
              onClick={() => {
                expand(false);
                visit(i);
              }}
            >
              Read <ArrowUpRight />
            </Button>
            <Button
              variant="ghost"
              aria-pressed={saved.includes(article.id)}
              onClick={() => save({ saved: toggle(saved, article.id) })}
            >
              {saved.includes(article.id) ? "Saved" : "Save"}
            </Button>
            <Button variant="ghost" onClick={openAtlas}>
              Show citations
            </Button>
          </div>
          {!axes && (
            <div className="pairScore">
              <Picker label="Compare with" i={other} choose={pair} />
              <output>
                <b>{scoreLabel(similarity)}</b> cosine ·{" "}
                {other === i ? "Same entry" : "#" + rank + " of 1,745"}
              </output>
            </div>
          )}
          {axes ? (
            <>
              <div
                className="termRank"
                role="group"
                aria-label="Rank articles by"
              >
                {["X", "Y", "Z", "All three"].map((name, k) => (
                  <button
                    key={name}
                    aria-pressed={sortBy === k}
                    onClick={() => sort(k)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <h3>
                {sortBy === 3
                  ? "Strong on all three"
                  : "Closest to “" + axes.names[sortBy] + "”"}
              </h3>
              {matches.length > 0 && (
                <div className="termPages">
                  <button
                    aria-label="Previous matches"
                    disabled={!page}
                    onClick={() => setPage(page - 1)}
                  >
                    ←
                  </button>
                  <span>
                    {page * 10 + 1}–{Math.min(matches.length, (page + 1) * 10)}{" "}
                    of {matches.length.toLocaleString("en-US")}
                  </span>
                  <button
                    aria-label="Next matches"
                    disabled={(page + 1) * 10 >= matches.length}
                    onClick={() => setPage(page + 1)}
                  >
                    →
                  </button>
                </div>
              )}
            </>
          ) : (
            <h3>Related articles</h3>
          )}
          {!related.length && <p>No shared matches. Try changing a concept.</p>}
          {(axes ? matches.slice(page * 10, page * 10 + 10) : related).map(
            (j: number) => (
              <button key={j} className="row" onClick={() => choose(j)}>
                <span className={axes ? "rankedMatch" : "matchLine"}>
                  {data.nodes[j].name}
                  <small title={axes ? undefined : "Cosine similarity"}>
                    {axes
                      ? sortBy === 3
                        ? scores(j)
                        : scoreLabel(axes.scores[sortBy][j]) + " similarity"
                      : scoreLabel(cosine(vectors[i], vectors[j]))}
                  </small>
                </span>
              </button>
            ),
          )}
        </div>
      </div>
      <details>
        <summary>How to read this map</summary>
        <p>
          {vectors[0].length === 3072
            ? "Each article has a 3,072-dimensional vector. We embed passages with OpenAI’s text-embedding-3-large, average them by token count and normalize the result."
            : "Each article has a 192-dimensional vector. We downweight common words (TF–IDF), then use latent semantic analysis to group words that occur in similar texts."}{" "}
          Cosine compares the directions of two vectors. A score of 1 means
          identical directions, 0 means perpendicular. A high score can also
          mean two writers disagree about the same subject.
        </p>
        <p>
          {layouts.UMAP && descriptions[layout]} Drag to rotate the map. Select
          a discipline to highlight its articles and select it again to clear.
          Colours show each article’s primary discipline in the archive.
          {layouts.UMAP &&
            " t-SNE and UMAP emphasize local neighbourhoods. PCA lets you choose three perpendicular directions, ordered by how much variation they capture."}{" "}
          Nearby points are an approximation. The teal line joins the pair you
          select. The pair score and ranking use all{" "}
          {vectors[0].length.toLocaleString("en-US")} dimensions.
        </p>
        <p>
          Words and phrases compare standalone term embeddings with each full
          article using cosine similarity. An article result uses its full text
          instead. A topic averages its articles. Percentile rank spreads out
          crowded scores. Halfway along an axis means half the archive scored
          lower. Uncheck it for a linear scale from −1 to 1. The panel always
          gives raw scores. Nearby citations optionally blends in two rounds of
          neighbours. The joint ranking uses the harmonic mean of positive
          scores.
        </p>
        <p>For citations and the radial tree, choose Show citations.</p>
        <p>
          Text comes from the{" "}
          <a href="https://huggingface.co/datasets/AiresPucrs/stanford-encyclopedia-philosophy">
            AiresPucrs paragraph corpus
          </a>{" "}
          and nine archived SEP articles from 2019–21. Revisions may differ from
          the Winter 2021 reader.
        </p>
      </details>
    </section>
  );
}
