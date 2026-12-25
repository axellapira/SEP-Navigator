import { useState, useMemo } from "react";
import { hierarchy, pack } from "d3-hierarchy";
import {
  ArrowLeft,
  Orbit,
  Network,
  Waypoints,
  CircleDot,
  ChartPie,
  Pentagon,
} from "lucide-react";
import { data, all, set, useStore } from "./store";
import { random } from "./graph.mjs";

import ReadingMap from "./ReadingMap";
import "./atlas-study.css";

const keys = ["radial", "packing", "voronoi", "sunburst"];
const names = ["Radial tree", "Circle packing", "Voronoi", "Sunburst"];
const icons = [Waypoints, CircleDot, Pentagon, ChartPie];
const short: Record<string, string> = {
  "History of Philosophy": "History",
  "Philosophy of Knowledge": "Knowledge",
  "Moral Philosophy": "Morals",
  "Philosophy of Logic": "Logic",
  "Latin American and Iberian Philosophy": "Latin America",
  "Aesthetics and Philosophy of Art": "Aesthetics",
  "Social and Political Philosophy": "Social & political",
  "Metaphysics of knowledge": "Metaphysics",
  "Philosophy of Computer Science": "Computing",
  Thinker: "Thinkers",
};
const label = (s: string) =>
  short[s] || s.replace(/^Philosophy of | Philosophy$/g, "");
type Group = { name: string; c: number; ids: number[]; children?: Group[] };
function groups() {
  return data.categories.map((name, c) => {
    const ids = all.filter((i) => data.nodes[i].c === c);
    const children = Array.from(
      new Set(ids.map((i) => data.nodes[i].topic)),
      (name) => ({
        name,
        c,
        ids: ids.filter((i) => data.nodes[i].topic === name),
      }),
    );
    return { name, c, ids, children };
  });
}
const at = (angle: number, r: number) => [
  r * Math.cos(angle),
  r * Math.sin(angle),
];
const tau = 2 * Math.PI;
const color = (g: Group) => "var(--c" + g.c + ")";
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
function sector(start: number, end: number, a: number, b: number) {
  const large = +(end - start > Math.PI);
  return (
    "M" +
    at(start, a) +
    "L" +
    at(start, b) +
    "A" +
    [b, b, 0, large, 1, ...at(end, b)] +
    "L" +
    at(end, a) +
    "A" +
    [a, a, 0, large, 0, ...at(start, a)] +
    "Z"
  );
}
type Props = { items: Group[]; pick: (group: Group) => void };
function Rings({ items, pick, tree }: { tree: boolean } & Props) {
  const focused = useStore((s) => s.topic);
  const total = items.reduce((n, g) => n + g.ids.length, 0);
  let angle = -Math.PI / 2;
  const direction = (a: number) => (Math.cos(a) < 0 ? 180 : 0);
  const rotate = (a: number) => "rotate(" + (a * 360) / tau + ")";
  const root = !!items[0].children;
  return (
    <>
      {tree &&
        [76, 160, 248, 284].map((r) => (
          <circle
            key={r}
            r={r}
            fill="none"
            stroke="var(--line)"
            strokeDasharray="2 5"
          />
        ))}
      {items.map((g) => {
        const children = g.children ?? [g];
        const start = angle + 0.014;
        angle +=
          tau *
          (tree
            ? 0.42 / items.length + (0.58 * g.ids.length) / total
            : g.ids.length / total);
        const end = angle - 0.014,
          mid = (start + end) / 2;
        const anchor = at(mid, 118);
        let cursor = start;
        const ticks = range(g.ids.length)
          .map((i) => {
            const a = start + ((end - start) * (i + 0.5)) / g.ids.length;
            return (
              "M" +
              at(a, tree ? 264 : 249) +
              "L" +
              at(
                a,
                tree
                  ? 279 +
                      Math.min(
                        18,
                        Math.sqrt(data.nodes[g.ids[i]].incoming) * 1.4,
                      )
                  : 287,
              )
            );
          })
          .join("");
        return (
          <g
            className="branchStudy"
            role="button"
            tabIndex={0}
            aria-label={g.name}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                pick(g);
              }
            }}
            data-topic={g.name}
            data-focused={focused === g.name || undefined}
            key={g.name}
            style={{ color: color(g) }}
            onClick={() => pick(g)}
          >
            <title>
              {g.name} · {g.ids.length} articles
            </title>
            <path d={sector(start, end, 42, 298)} fill="transparent" />
            {tree ? (
              <path
                d={"M0 0 Q" + at(mid - 0.32, 70) + " " + anchor}
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
              />
            ) : (
              <path
                d={sector(start, end, 57, 148)}
                fill="currentColor"
                opacity=".88"
              />
            )}
            <path
              d={ticks}
              stroke="currentColor"
              opacity={tree ? 0.82 : 0.74}
              strokeWidth={Math.min(
                tree ? 1.25 : 3,
                (210 * (end - start)) / g.ids.length,
              )}
            />
            {children.map((child) => {
              const from = cursor;
              cursor +=
                (end - start) *
                (tree
                  ? 0.65 / children.length +
                    (0.35 * child.ids.length) / g.ids.length
                  : child.ids.length / g.ids.length);
              const m = (from + cursor) / 2;
              const deg = direction(m);
              const txt = label(child.name);
              return (
                <g key={child.name}>
                  {tree ? (
                    <>
                      <path
                        d={
                          "M" +
                          anchor +
                          " C" +
                          at(mid, 166) +
                          " " +
                          at(m, 146) +
                          " " +
                          at(m, 188)
                        }
                        stroke="currentColor"
                        fill="none"
                        strokeWidth="1.65"
                      />
                      <path
                        d={range(Math.min(55, child.ids.length))
                          .map(
                            (i) =>
                              "M" +
                              at(m, 188) +
                              " Q" +
                              at(m, 233) +
                              " " +
                              at(
                                from +
                                  ((cursor - from) * (i + 0.5)) /
                                    Math.min(55, child.ids.length),
                                265,
                              ),
                          )
                          .join("")}
                        fill="none"
                        stroke="currentColor"
                        opacity=".36"
                        strokeWidth=".75"
                      />
                      <circle
                        cx={at(m, 188)[0]}
                        cy={at(m, 188)[1]}
                        r="3.2"
                        fill="currentColor"
                      />
                    </>
                  ) : (
                    <path
                      d={sector(from + 0.002, cursor - 0.002, 152, 245)}
                      fill="currentColor"
                      opacity=".24"
                      stroke="var(--surface)"
                      strokeWidth="2"
                    />
                  )}
                  {cursor - from > 0.046 && (
                    <text
                      className="topicType"
                      onClick={
                        tree && root
                          ? (e) => {
                              e.stopPropagation();
                              pick(child);
                            }
                          : undefined
                      }
                      transform={
                        rotate(m) +
                        " translate(" +
                        (tree ? 223 : 198) +
                        " 0) rotate(" +
                        deg +
                        ")"
                      }
                      fontSize={Math.min(
                        root ? 13 : 17,
                        (tree ? 152 : 170) / txt.length,
                        175 * (cursor - from),
                      )}
                    >
                      {txt}
                    </text>
                  )}
                </g>
              );
            })}
            {root && end - start > 0.14 && (
              <text
                className={tree ? "treeName" : "ringName"}
                transform={
                  rotate(mid) +
                  " translate(102 0) rotate(" +
                  (tree ? (-mid * 360) / tau : Math.sin(mid) > 0 ? -90 : 90) +
                  ")"
                }
                fontSize={Math.min(
                  tree ? 20 : 17,
                  ((end - start) * 148) / label(g.name).length,
                )}
              >
                {label(g.name)}
              </text>
            )}
          </g>
        );
      })}
      <circle
        r={tree ? 42 : 53}
        fill="var(--surface)"
        stroke="var(--accent)"
        strokeWidth="1.2"
      />
      <text fontSize="15" fill="var(--accent)" y="-7">
        {root ? "Philosophy" : "Articles"}
      </text>
      <text className="studyMono" y="13">
        {total.toLocaleString("en-US")}
      </text>
    </>
  );
}
function Packing({ items, pick }: Props) {
  const root = hierarchy<Group>(
    { name: "", ids: [], c: -1, children: items },
    (g) =>
      g.children ??
      g.ids.map((i) => ({ name: data.nodes[i].name, c: g.c, ids: [], i })),
  )
    .sum((g) => (g.ids.length === 0 && g.c >= 0 ? 1 : 0))
    .sort((a, b) => b.value! - a.value!);
  const layout = pack<Group>()
    .size([604, 604])
    .padding((g) => (g.depth === 0 ? 9 : g.depth === 1 ? 5 : 1.8))(root);
  return (
    <g transform="translate(-302 -302)">
      {layout.children?.map((g) => (
        <g
          className="branchStudy"
          key={g.data.name}
          onClick={() => pick(g.data)}
          style={{ color: color(g.data) }}
        >
          <circle
            cx={g.x}
            cy={g.y}
            r={g.r}
            fill="currentColor"
            fillOpacity=".065"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          {g.children
            ?.filter((t) => t.children)
            .map((t) => (
              <circle
                key={t.data.name}
                cx={t.x}
                cy={t.y}
                r={t.r}
                stroke="currentColor"
                strokeOpacity=".5"
                fill="currentColor"
                fillOpacity=".075"
              />
            ))}
          <path
            d={g
              .leaves()
              .map((p) => "M" + [p.x, p.y] + "h.01")
              .join("")}
            stroke="currentColor"
            strokeWidth={Math.max(1, g.leaves()[0].r * 1.4)}
            strokeLinecap="round"
            opacity=".75"
          />
          <text
            x={g.x}
            y={g.y - 7}
            className="treeName"
            fontSize={Math.min(25, (g.r * 3) / label(g.data.name).length)}
          >
            {label(g.data.name)}
          </text>
          <text className="studyMono halo" x={g.x} y={g.y + 15}>
            {g.data.ids.length}
          </text>
        </g>
      ))}
    </g>
  );
}
type Point = [number, number];
function centroid(poly: Point[]): Point {
  let x = 0,
    y = 0,
    sum = 0;
  poly.forEach(([a, b], i) => {
    const [c, d] = poly[(i + 1) % poly.length],
      w = a * d - b * c;
    sum += w;
    x += (a + c) * w;
    y += (b + d) * w;
  });
  return [x / (3 * sum), y / (3 * sum)];
}
function cells(bounds: Point[], points: Point[]) {
  return points.map(([x, y], i) => {
    let poly = bounds;
    points.forEach(([a, b], j) => {
      if (i === j) return;
      const dist = ([p, q]: Point) =>
        (p - (a + x) / 2) * (a - x) + (q - (b + y) / 2) * (b - y);
      const next: Point[] = [];
      poly.forEach((p, k) => {
        const q = poly[(k + 1) % poly.length],
          v = dist(p),
          w = dist(q);
        if (v <= 0) next.push(p);
        if (v <= 0 !== w <= 0)
          next.push([
            p[0] + (v / (v - w)) * (q[0] - p[0]),
            p[1] + (v / (v - w)) * (q[1] - p[1]),
          ]);
      });
      poly = next;
    });
    return poly;
  });
}
function inside(poly: Point[], rng: () => number, n: number) {
  const [x, y] = centroid(poly);
  const areas = poly.map(([a, b], i) => {
    const [c, d] = poly[(i + 1) % poly.length];
    return Math.abs((a - x) * (d - y) - (b - y) * (c - x));
  });
  const total = areas.reduce((a, b) => a + b);
  return range(n).map(() => {
    let r = rng() * total;
    const k = areas.findIndex((a) => (r -= a) <= 0);
    const [a, b] = poly[k],
      [c, d] = poly[(k + 1) % poly.length];
    const u = Math.sqrt(rng()),
      v = rng();
    return [
      x * (1 - u) + u * (a * v + c * (1 - v)),
      y * (1 - u) + u * (b * v + d * (1 - v)),
    ] as Point;
  });
}
function Territories({ items, pick }: Props) {
  const rng = random(831);
  const shape: Point[] = [
    [-398, -192],
    [-266, -267],
    [-60, -273],
    [140, -246],
    [305, -272],
    [406, -135],
    [383, 12],
    [412, 147],
    [296, 249],
    [137, 236],
    [-41, 284],
    [-194, 246],
    [-331, 258],
    [-415, 103],
    [-385, -66],
  ];
  const seeds: Point[] = items[0].children
    ? [
        [190, -150],
        [-200, -123],
        [308, 116],
        [-197, 149],
        [63, 130],
      ]
    : inside(shape, rng, items.length);
  let regions = cells(shape, seeds);
  if (!items[0].children)
    for (let k = 0; k < 4; k++) regions = cells(shape, regions.map(centroid));
  return (
    <>
      {range(13).map((k) => (
        <path
          key={k}
          stroke="var(--line)"
          fill="none"
          strokeDasharray="2 4"
          d={"M" + [-420 + k * 70, -290] + "q" + [(k - 6) * 16, 290, 0, 580]}
        />
      ))}
      {range(9).map((k) => (
        <path
          key={k}
          stroke="var(--line)"
          fill="none"
          strokeDasharray="2 4"
          d={"M" + [-430, -280 + k * 70] + "q" + [430, (k - 4) * 18, 860, 0]}
        />
      ))}
      {items.map((g, i) => {
        const poly = regions[i],
          [x, y] = centroid(poly);
        const sub = g.children ?? [g];
        let parts = cells(poly, inside(poly, rng, sub.length));
        for (let k = 0; k < 3; k++) parts = cells(poly, parts.map(centroid));
        return (
          <g
            className="branchStudy"
            role="button"
            tabIndex={0}
            aria-label={g.name}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                pick(g);
              }
            }}
            data-topic={g.name}
            key={g.name}
            style={{ color: color(g) }}
            onClick={() => pick(g)}
          >
            <polygon
              points={poly.join(" ")}
              fill="var(--surface)"
              stroke="var(--surface)"
              strokeWidth="6"
              strokeLinejoin="round"
            />
            {parts.map((p, j) => (
              <g key={j}>
                <polygon
                  points={p.join(" ")}
                  fill="currentColor"
                  fillOpacity={0.065 + 0.032 * (j % 4)}
                  stroke="currentColor"
                  strokeOpacity=".44"
                  strokeDasharray="3 3"
                />
                <path
                  d={inside(p, rng, sub[j].ids.length)
                    .map(([a, b]) => "M" + [a, b] + "h.01")
                    .join("")}
                  stroke="currentColor"
                  strokeWidth="3.3"
                  strokeLinecap="square"
                  opacity=".72"
                />
              </g>
            ))}
            <polygon
              points={poly.join(" ")}
              stroke="currentColor"
              strokeWidth="1.4"
              fill="none"
            />
            <text
              x={x}
              y={y - 8}
              className="treeName"
              fontSize={Math.min(29, 330 / label(g.name).length)}
            >
              {label(g.name)}
            </text>
            <text className="studyMono halo" x={x} y={y + 18}>
              {g.ids.length} ARTICLES
            </text>
          </g>
        );
      })}
    </>
  );
}
export function RadialTree() {
  const tree = useMemo(groups, []);
  const cat = useStore((s) => s.cat);
  const items = tree[cat]?.children ?? tree;
  function pick(g: Group) {
    set({ cat: g.c, topic: g.children ? "" : g.name, local: null });
  }
  const initial = keys.indexOf(
    new URLSearchParams(location.search).get("study") ?? "",
  );
  const [mode, change] = useState(Math.max(initial, 0));
  const props = { items, pick };
  return (
    <>
      <div className="radialPane">
        <svg
          className="atlasPlate"
          viewBox={mode === 2 ? "-435 -303 870 606" : "-315 -315 630 630"}
          key={cat + ":" + mode}
          role="group"
          aria-label={names[mode] + " of " + (tree[cat]?.name ?? "philosophy")}
        >
          {mode === 1 ? (
            <Packing {...props} />
          ) : mode === 2 ? (
            <Territories {...props} />
          ) : (
            <Rings {...props} tree={mode === 0} />
          )}
        </svg>
      </div>
      {initial >= 0 && (
        <div className="studyChoices" aria-label="Compare layouts">
          {names.map((name, k) => {
            const Icon = icons[k];
            return (
              <button
                key={name}
                title={name}
                aria-label={name}
                aria-pressed={mode === k}
                onClick={() => change(k)}
              >
                <Icon />
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

export default function AtlasViews({
  children,
}: {
  children: React.ReactNode;
}) {
  const view = useStore((s) => s.atlasView);
  const cat = useStore((s) => s.cat),
    topic = useStore((s) => s.topic);
  const visible = useMemo(
    () =>
      cat === -1
        ? all
        : all.filter(
            (i) =>
              data.nodes[i].c === cat &&
              (!topic || data.nodes[i].topic === topic),
          ),
    [cat, topic],
  );
  const connections = view === "citations";
  const [opened, keep] = useState(!connections);
  function switchView(atlasView: typeof view) {
    if (atlasView === "meaning") keep(true);
    set({ atlasView });
  }
  return (
    <div className="atlasWorkspace">
      <div className="atlasSwitch" role="group" aria-label="Atlas views">
        <h1>Atlas</h1>
        <button
          aria-label="Meaning"
          aria-pressed={!connections}
          onClick={() => switchView("meaning")}
        >
          <Orbit />
          <span>
            Meaning<small>3D map of ideas</small>
          </span>
        </button>
        <button
          aria-label="Connections"
          aria-pressed={connections}
          onClick={() => switchView("citations")}
        >
          <Network />
          <span>
            Connections<small>Topics and citations</small>
          </span>
        </button>
      </div>
      {connections && children}
      {(opened || !connections) && (
        <div hidden={connections} className="atlasMeaning">
          {cat !== -1 && (
            <button
              className="studyBack"
              onClick={() =>
                set({ cat: topic ? cat : -1, topic: "", local: null })
              }
            >
              <ArrowLeft />
              {topic || data.categories[cat]} · {visible.length} articles
            </button>
          )}
          <ReadingMap atlas={() => switchView("citations")} scope={visible} />
        </div>
      )}
    </div>
  );
}
