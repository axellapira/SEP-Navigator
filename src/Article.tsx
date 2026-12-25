import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  PanelsTopLeft,
  PanelBottomClose,
  Bookmark,
  X,
  ExternalLink,
  Orbit,
  Waypoints,
  Pin,
  Minus,
  Maximize2,
  Copy,
  Check,
} from "lucide-react";
import { archive } from "./graph.mjs";
import {
  data,
  g,
  useStore,
  save,
  set,
  toggle,
  visit,
  pick,
  focusEntry,
  raiseWindow,
  toggleDesk,
  dismissWindow,
} from "./store";
import { Rows } from "./ui";

export default function Article({
  atlas,
  inAtlas,
}: {
  atlas: () => void;
  inAtlas: boolean;
}) {
  const { desk, selected, pinned, stack } = useStore();
  const order = [...desk].reverse();
  const tasks = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tasks.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [selected]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[role=dialog]"))
        set({ selected: null });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <>
      {selected != null && (
        <div className="taskbar" role="toolbar" aria-label="Article windows">
          <button
            onClick={toggleDesk}
            title="Minimize all"
            aria-label="Minimize all"
          >
            <PanelBottomClose />
          </button>
          <div ref={tasks} className="tasks">
            {order.map((i) => (
              <button
                key={i}
                aria-pressed={selected === i}
                title={data.nodes[i].name}
                onClick={() => raiseWindow(i)}
              >
                {data.nodes[i].name}
              </button>
            ))}
          </div>
          <button
            title="Restore all"
            aria-label="Restore all"
            onClick={() =>
              set({ stack: [...order.filter((j) => j !== selected), selected] })
            }
          >
            <PanelsTopLeft />
          </button>
          <button
            title="Close all articles"
            aria-label="Close all articles"
            onClick={() =>
              set({ selected: null, desk: [], stack: [], pinned: null })
            }
          >
            <X />
            Close all
          </button>
        </div>
      )}
      {order.map((i) => (
        <ReadingWindow
          key={i}
          i={i}
          atlas={atlas}
          inAtlas={inAtlas}
          active={selected === i}
          pinned={pinned === i}
          visible={selected != null && (stack.includes(i) || selected === i)}
        />
      ))}
    </>
  );
}
function ReadingWindow({
  i,
  active,
  visible,
  pinned,
  atlas,
  inAtlas,
}: {
  i: number;
  active: boolean;
  visible: boolean;
  pinned: boolean;
  atlas: () => void;
  inAtlas: boolean;
}) {
  const local = useStore((s) => s.local);
  const view = useStore((s) => s.atlasView);
  const { desk, stack, p, pinned: pin } = useStore();
  const [tab, switchTab] = useState(0),
    [dir, direction] = useState(0),
    [full, maximize] = useState(false);
  const [copied, copy] = useState(false);
  const box = useRef<HTMLElement>(null);
  const n = data.nodes[i],
    id = n.id,
    url = archive + id,
    saved = p.saved.includes(id);
  const related: number[] = [...g.adj[i]];
  const unseen = related.filter((j) => !p.visited.includes(data.nodes[j].id));
  const topics = new Set(p.saved.map((id) => data.nodes[g.ids.get(id)]?.topic));
  const personal = unseen.filter((j) => topics.has(data.nodes[j].topic));
  const lists = Object.keys(p.lists);
  const reset = () => {
    if (box.current)
      for (const prop of ["left", "top", "right", "height", "width"])
        box.current.style.removeProperty(prop);
  };
  useEffect(() => {
    reset();
    maximize(false);
  }, [pin]);
  useEffect(() => {
    window.addEventListener("resize", reset);
    return () => window.removeEventListener("resize", reset);
  }, []);
  const drag = useRef<{ x: number; y: number } | null>(null);
  async function cite() {
    const text =
      n.author +
      ". “" +
      n.name +
      ".” Stanford Encyclopedia of Philosophy, Winter 2021 Edition. " +
      url;
    try {
      await navigator.clipboard.writeText(text);
      copy(true);
      setTimeout(() => copy(false), 1800);
    } catch {
      prompt("Copy reference", text);
    }
  }
  return (
    <aside
      aria-label={n.name}
      ref={box}
      className={
        "sheet readingWindow " +
        (active ? "focused " : "") +
        (full ? "maxed " : "") +
        (pinned ? "pinned " : "") +
        (pin != null ? "paired" : "")
      }
      style={
        {
          "--slot": desk.length - 1 - desk.indexOf(i),
          "--layer": active ? 10 : 5 + stack.indexOf(i),
        } as React.CSSProperties
      }
      hidden={!visible}
      onPointerDownCapture={() => {
        if (!active) raiseWindow(i);
      }}
    >
      <div
        className="titlebar"
        onDoubleClick={(e) => {
          if (!(e.target as Element).closest("button")) {
            reset();
            maximize(!full);
          }
        }}
        onPointerDown={(e) => {
          if (
            full ||
            innerWidth < 761 ||
            (e.target as Element).closest("button")
          )
            return;
          const r = box.current!.getBoundingClientRect();
          drag.current = { x: e.clientX - r.left, y: e.clientY - r.top };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const el = box.current!,
            d = drag.current;
          if (!d) return;
          el.style.left =
            Math.min(
              innerWidth - el.offsetWidth,
              Math.max(0, e.clientX - d.x),
            ) + "px";
          el.style.top =
            Math.min(
              innerHeight - 46 - el.offsetHeight,
              Math.max(54, e.clientY - d.y),
            ) + "px";
          el.style.right = "auto";
        }}
        onLostPointerCapture={() => (drag.current = null)}
      >
        <div className="lights">
          <button
            aria-label="Close article"
            title="Close"
            onClick={() => dismissWindow(i, true)}
          >
            <X />
          </button>
          <button
            aria-label="Minimize"
            title="Minimize to desk"
            onClick={() => dismissWindow(i)}
          >
            <Minus />
          </button>
          <button
            aria-label="Maximize"
            title="Maximize or restore"
            onClick={() => {
              reset();
              maximize(!full);
            }}
          >
            <Maximize2 />
          </button>
        </div>
        <strong>{n.name}</strong>
        <button
          className="pin"
          aria-label="Pin for comparison"
          aria-pressed={pinned}
          title="Keep this entry on the left while opening another"
          onClick={() => set({ pinned: pinned ? null : i, selected: i })}
        >
          <Pin />
        </button>
      </div>
      <div className="readerTools">
        {["Read", "Links", "Notes"].map((label, k) => (
          <button key={k} aria-pressed={tab === k} onClick={() => switchTab(k)}>
            {label}
          </button>
        ))}
        <span />
        <button
          aria-label="Save entry"
          title={saved ? "Remove bookmark" : "Bookmark"}
          aria-pressed={saved}
          onClick={() => save({ saved: toggle(p.saved, id) })}
        >
          <Bookmark fill={saved ? "currentColor" : "none"} />
        </button>
        <button
          aria-label="Copy citation"
          title="Copy reference"
          onClick={cite}
        >
          {copied ? <Check /> : <Copy />}
        </button>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          aria-label="Open in SEP"
          title="Open in the Stanford archive"
        >
          <ExternalLink />
        </a>
      </div>
      <iframe
        className="articleFrame"
        title={n.name}
        src={url + "#article"}
        hidden={tab !== 0}
      />
      {tab !== 0 && (
        <div className="marginNotes">
          <div className="eyebrow">{n.topic}</div>
          <h2>{n.name}</h2>
          <p>
            {n.author} · {n.words} words
          </p>
          {tab === 2 ? (
            <>
              <textarea
                value={p.notes[id] ?? ""}
                placeholder="Notes on this entry… Saved on this device."
                onChange={(e) =>
                  save({ notes: { ...p.notes, [id]: e.target.value } })
                }
              />
              <select
                aria-label="Add to collection"
                value=""
                onChange={(e) => {
                  const k =
                    e.target.value === "new"
                      ? prompt("Collection name")?.trim()
                      : lists[Number(e.target.value)];
                  if (k)
                    save({
                      lists: {
                        ...p.lists,
                        [k]: toggle(
                          Object.hasOwn(p.lists, k) ? p.lists[k] : [],
                          id,
                        ),
                      },
                    });
                }}
              >
                <option value="" disabled>
                  Manage collections
                </option>
                {lists.map((k, j) => (
                  <option key={k} value={j}>
                    {p.lists[k].includes(id) ? "Remove from" : "Add to"} {k}
                  </option>
                ))}
                <option value="new">+ New collection</option>
              </select>
            </>
          ) : (
            <>
              <div className="segment panel">
                {["All", "Cites", "Cited by"].map((s, j) => (
                  <button
                    key={s}
                    aria-pressed={dir === j}
                    onClick={() => direction(j)}
                  >
                    {s} {[g.adj, g.out, g.incoming][j][i].size}
                  </button>
                ))}
              </div>
              <Rows key={dir} ids={[...[g.adj, g.out, g.incoming][dir][i]]} />
            </>
          )}
        </div>
      )}
      <div className="windowFoot">
        {inAtlas && (
          <button onClick={() => set({ selected: null })}>
            <ArrowLeft />
            {view === "citations" ? "Back to graph" : "Back to map"}
          </button>
        )}
        {(!inAtlas || view !== "citations" || local !== i) && (
          <button
            onClick={() => {
              focusEntry(i);
              if (!inAtlas) atlas();
            }}
          >
            <Orbit />
            Local graph
          </button>
        )}
        {!!related.length && (
          <button
            onClick={() =>
              visit(
                pick(
                  personal.length ? personal : unseen.length ? unseen : related,
                ),
              )
            }
          >
            <Waypoints />
            Rabbit hole
          </button>
        )}
        {!inAtlas && (
          <a href={url} target="_blank" rel="noreferrer">
            SEP ↗
          </a>
        )}
      </div>
    </aside>
  );
}
