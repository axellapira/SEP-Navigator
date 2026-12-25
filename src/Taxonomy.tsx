import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { RadialTree } from "./AtlasStudy";
import { Rows } from "./ui";
import { data, focusEntry, useSelection, useStore } from "./store";
import { normalize } from "./graph.mjs";
import { List, Waypoints, Plus, Minus, Maximize } from "lucide-react";

const polar = (a: number, r: number) => [Math.cos(a) * r, Math.sin(a) * r];
const shorten = (text: string, limit: number) =>
  text.length <= limit ? text : text.slice(0, limit - 1).trimEnd() + "…";

function Articles({ pool }: { pool: number[] }) {
  const selected = useStore((s) => s.local);
  const [list, show] = useState(false);
  const [query, search] = useState("");
  const [hover, point] = useState<number | null>(null);
  const [scale, zoom] = useState(1);
  const [width, resize] = useState(400);
  const viewport = useRef<HTMLDivElement>(null);
  const ids = useMemo(
    () =>
      [...pool].sort((a, b) =>
        data.nodes[a].name.localeCompare(data.nodes[b].name, "en"),
      ),
    [pool],
  );
  const results = useMemo(() => {
    const q = normalize(query);
    return q
      ? ids.filter((i) => normalize(data.nodes[i].name).includes(q))
      : ids;
  }, [ids, query]);
  const count = ids.length;
  const tickRadius = count <= 18 ? 143 : 194;
  const step = (2 * Math.PI) / count;
  const start = -Math.PI / 2 + step / 2;
  const angle = (k: number) => start + k * step;
  const current = hover ?? selected;
  const currentIndex = current == null ? -1 : ids.indexOf(current);
  const cursor = useRef(0);
  useLayoutEffect(() => {
    const box = viewport.current;
    if (!box) return;
    const ob = new ResizeObserver(() => {
      if (box.clientWidth && box.clientHeight)
        resize(Math.min(box.clientHeight, box.clientWidth));
    });
    ob.observe(box);
    return () => ob.disconnect();
  }, [list]);
  useLayoutEffect(() => {
    const box = viewport.current;
    if (!box) return;
    const a = angle(cursor.current);
    // Centre on the chosen tip, leaving space for its outward-facing title.
    const tip = tickRadius - (count > 80 ? (cursor.current % 3) * 4 : 0);
    const radius =
      scale > 1 ? (width * scale * tip) / 640 + Math.min(52, width * 0.19) : 0;
    box.scrollLeft =
      (box.scrollWidth - box.clientWidth) / 2 + Math.cos(a) * radius;
    box.scrollTop =
      (box.scrollHeight - box.clientHeight) / 2 + Math.sin(a) * radius;
  }, [scale, width, list]);
  function magnify(z: number) {
    if (currentIndex >= 0) cursor.current = currentIndex;
    zoom(z);
  }
  const units = 640 / (width * scale);
  const textSize = Math.min(34, 13 * units);
  // Reserve enough arc length for each label at the innermost edge.
  const stride = Math.max(1, Math.ceil((textSize * 1.2) / (step * 194)));
  const maxScale =
    2 **
    Math.ceil(Math.log2(Math.max(2, (13 * 1.2 * 640) / (194 * step * width))));
  const clusters = count <= 18 ? count : Math.min(26, Math.ceil(count / 6));
  const trim = Math.max(5, Math.floor((300 - tickRadius) / (textSize * 0.54)));
  return (
    <>
      <div className="leafTools">
        <button
          aria-expanded={list}
          onClick={() => {
            show(!list);
            point(null);
          }}
        >
          {list ? (
            <>
              <Waypoints />
              Show tree
            </>
          ) : (
            <>
              <List />
              Browse {count} articles
            </>
          )}
        </button>
        {!list && (
          <>
            <button
              aria-label="Zoom out of article tree"
              disabled={scale === 1}
              onClick={() => magnify(scale / 2)}
            >
              <Minus />
            </button>
            <button aria-label="Fit article tree" onClick={() => magnify(1)}>
              <Maximize />
            </button>
            <button
              aria-label="Zoom into article tree"
              disabled={scale >= maxScale}
              onClick={() => magnify(scale * 2)}
            >
              <Plus />
            </button>
          </>
        )}
      </div>
      {list ? (
        <div className="leafList">
          <input
            aria-label="Filter articles"
            placeholder="Filter articles…"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <Rows ids={results} current={selected} onPick={focusEntry} />
        </div>
      ) : (
        <>
          <div className="leafViewport" ref={viewport}>
            <svg
              viewBox="-320 -320 640 640"
              className="leafWheel"
              role="group"
              aria-label="Articles by title"
              style={{ width: width * scale, height: width * scale }}
              onPointerLeave={() => point(null)}
            >
              {[91, tickRadius, 308].map((r) => (
                <circle
                  key={r}
                  r={r}
                  fill="none"
                  stroke="var(--line)"
                  strokeDasharray="2 4"
                />
              ))}
              {Array.from({ length: clusters }, (_, k) => {
                const a = ((k + 0.5) * 2 * Math.PI) / clusters - Math.PI / 2;
                return (
                  <path
                    key={k}
                    fill="none"
                    stroke="var(--branch)"
                    strokeWidth="2.6"
                    d={"M0 0 Q" + polar(a - 0.28, 62) + " " + polar(a, 92)}
                  />
                );
              })}
              {ids.map((id, k) => {
                const a = angle(k),
                  flip = Math.cos(a) < 0;
                const group = Math.floor(((k + 0.5) * clusters) / count);
                const parent =
                  ((group + 0.5) * 2 * Math.PI) / clusters - Math.PI / 2;
                const name = data.nodes[id].name;
                const on = current === id;
                const r = tickRadius - (count > 80 ? (k % 3) * 4 : 0);
                const size = Math.max(
                  0.7,
                  Math.min(r * step * 0.85, 12, 7 * units),
                );
                const [x, y] = polar(a, r);
                const offset = currentIndex;
                const distance = Math.abs(k - offset);
                const clear =
                  offset < 0 || Math.min(distance, count - distance) >= stride;
                const half = step / 2;
                const from = polar(a - half, 100),
                  to = polar(a + half, 100);
                return (
                  <g
                    key={id}
                    role="button"
                    className="articleTip"
                    aria-label={name}
                    aria-current={id === selected ? "true" : undefined}
                    tabIndex={id === (selected ?? ids[0]) ? 0 : -1}
                    onClick={() => focusEntry(id)}
                    onPointerEnter={(e) => {
                      if (e.pointerType === "mouse") point(id);
                    }}
                    onFocus={() => point(id)}
                    onBlur={() => point(null)}
                    onKeyDown={(e) => {
                      if (e.key === " " || e.key === "Enter") {
                        e.preventDefault();
                        focusEntry(id);
                      }
                      if (
                        [
                          "ArrowLeft",
                          "ArrowRight",
                          "ArrowUp",
                          "ArrowDown",
                        ].includes(e.key)
                      ) {
                        e.preventDefault();
                        const next =
                          (k +
                            count +
                            (e.key === "ArrowLeft" || e.key === "ArrowUp"
                              ? -1
                              : 1)) %
                          count;
                        const el =
                          e.currentTarget.parentElement?.querySelectorAll<SVGGElement>(
                            ".articleTip",
                          )[next];
                        el?.focus({ preventScroll: true });
                        el?.querySelector("rect")?.scrollIntoView({
                          block: "nearest",
                          inline: "nearest",
                        });
                      }
                    }}
                  >
                    <title>{name}</title>
                    <path
                      stroke={on ? "var(--accent)" : "var(--branch)"}
                      strokeWidth={Math.min(
                        on ? 3 : count > 80 ? 0.85 : 1.6,
                        units * (on ? 2 : 1.15),
                      )}
                      opacity={on ? 1 : 0.65}
                      fill="none"
                      d={
                        "M" +
                        polar(parent, 92) +
                        " Q" +
                        polar(parent, r * 0.74) +
                        " " +
                        [x, y]
                      }
                    />
                    <path
                      d={
                        "M" +
                        from +
                        "L" +
                        polar(a - half, 314) +
                        "A314 314 0 0 1 " +
                        polar(a + half, 314) +
                        "L" +
                        to +
                        "Z"
                      }
                      fill="transparent"
                    />
                    <g
                      transform={
                        "rotate(" +
                        (a * 180) / Math.PI +
                        ") translate(" +
                        r +
                        " 0)"
                      }
                      pointerEvents="none"
                    >
                      <rect
                        x={-size / 2}
                        y={-size / 2}
                        width={size}
                        height={size}
                        fill={on ? "var(--accent)" : "var(--branch)"}
                      />
                      {(on || (k % stride === 0 && clear)) && (
                        <text
                          transform={
                            "translate(" +
                            (size / 2 + 4) +
                            " 0) rotate(" +
                            (flip ? 180 : 0) +
                            ")"
                          }
                          textAnchor={flip ? "end" : "start"}
                          dominantBaseline="central"
                          fill={on ? "var(--accent)" : "var(--text)"}
                          fontSize={textSize}
                          fontWeight={on ? 700 : 500}
                        >
                          {shorten(name, trim)}
                        </text>
                      )}
                    </g>
                  </g>
                );
              })}
              <circle
                r="54"
                fill="var(--surface)"
                stroke="var(--branch)"
                strokeWidth="1.8"
              />
              <text
                textAnchor="middle"
                y="2"
                fontSize="32"
                fill="var(--branch)"
                fontFamily="var(--serif)"
              >
                {count}
              </text>
              <text textAnchor="middle" y="24" fontSize="15" fill="var(--text)">
                articles
              </text>
            </svg>
          </div>
          <div
            className="articleCaption"
            title={current == null ? undefined : data.nodes[current].name}
          >
            {current == null
              ? "Select a tip to see its citations"
              : data.nodes[current].name}
          </div>
        </>
      )}
    </>
  );
}

export default function Taxonomy() {
  const cat = useStore((s) => s.cat),
    topic = useStore((s) => s.topic);
  const { pool } = useSelection(false);
  return (
    <div
      className="taxonomy radialNav"
      style={{ "--branch": "var(--c" + cat + ")" } as CSSProperties}
    >
      {topic ? <Articles key={topic} pool={pool} /> : <RadialTree />}
    </div>
  );
}
