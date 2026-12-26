import { neighbourCounts } from "./graph.mjs";
import { pages, icons, pageHashes } from "./navigation";
import { createRoot } from "react-dom/client";
import {
  lazy,
  Suspense,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Download,
  Upload,
  ArrowLeft,
  Search,
  Moon,
  Sun,
  CircleHelp,
  X,
  ArrowUpRight,
} from "lucide-react";
import { animate } from "motion/mini";
import {
  data,
  g,
  load,
  restore,
  toggleDesk,
  validate,
  byId,
  useStore,
  useSelection,
  set,
  save,
  visit,
  pick,
  all,
  colors,
  ink,
} from "./store";
import { Button } from "./ui";
import Network from "./Network";
import Dock from "./react-bits/Dock";
import { BookOpen, Dices } from "lucide-react";
import "./style.css";
import "./desk.css";
import "./atlas-study.css";
import { AtlasSkeleton } from "./MapSkeleton";
const Taxonomy = lazy(() => import("./Taxonomy")),
  Article = lazy(() => import("./Article")),
  MiddleGround = lazy(() => import("./MiddleGround")),
  Game = lazy(() => import("./Game"));
const AtlasViews = lazy(() => import("./AtlasStudy"));
const loadLanding = () => import("./Landing");
const Landing = lazy(loadLanding);
function dismissOpening() {
  const opening = document.getElementById("opening");
  if (!opening) return;
  opening.classList.add("done");
  opening.setAttribute("aria-hidden", "true");
  window.setTimeout(() => opening.remove(), 250);
}
function Backup() {
  const p = useStore((s) => s.p);
  return (
    <div className="actions">
      <a
        className="btn outlineBtn"
        href={
          "data:application/json;charset=utf-8," +
          encodeURIComponent(JSON.stringify(p))
        }
        download="sep-navigator.json"
      >
        <Download />
        Export
      </a>
      <label className="btn outlineBtn">
        <Upload />
        Import
        <input
          className="sr-only"
          type="file"
          accept=".json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            e.target.value = "";
            try {
              const profile = validate(JSON.parse(await f.text()));
              if (
                confirm(
                  "Replace your notes, bookmarks and scores with this backup?",
                )
              ) {
                save(profile);
              }
            } catch {
              alert("Could not read this backup.");
            }
          }}
        />
      </label>
    </div>
  );
}
function SearchBox({ close }: { close: () => void }) {
  const [q, query] = useState(""),
    [index, focus] = useState(0);
  const saved = useStore((s) => s.p.saved);
  const hits: number[] = !q && saved.length ? byId(saved) : g.search(q, 40);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current
      ?.querySelector("[aria-selected=true]")
      ?.scrollIntoView({ block: "nearest" });
  }, [index]);
  function choose(i: number) {
    close();
    visit(i);
  }
  return (
    <>
      <Dialog.Title className="sr-only">Search the atlas</Dialog.Title>
      <label className="field">
        <Search />
        <input
          placeholder="Search entries, topics or authors…"
          aria-label="Search"
          value={q}
          onChange={(e) => {
            query(e.target.value);
            focus(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && hits[index] != null) choose(hits[index]);
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              focus(
                Math.max(
                  0,
                  Math.min(
                    hits.length - 1,
                    index + (e.key === "ArrowDown" ? 1 : -1),
                  ),
                ),
              );
            }
          }}
        />
      </label>
      <div className="results" ref={ref}>
        {!q && <small>{saved.length ? "Bookmarks" : "Most cited"}</small>}
        {hits.map((i, k) => (
          <button
            key={i}
            className="row"
            aria-selected={k === index}
            onClick={() => choose(i)}
          >
            <span>
              {data.nodes[i].name}
              <small>{data.nodes[i].topic}</small>
            </span>
          </button>
        ))}
        {!hits.length && <p>No matches. Try a shorter title.</p>}
      </div>
    </>
  );
}
function Connections() {
  const cat = useStore((s) => s.cat),
    local = useStore((s) => s.local);
  const topic = useStore((s) => s.topic);
  const [ratio, divide] = useState(39);
  const { pool: visible, edges, active } = useSelection(false);
  const filtered = cat !== -1;
  const scope = local == null ? null : neighbourCounts(g.adj, active, local);
  const outsideOnly =
    filtered && local == null
      ? visible.filter(
          (i) => g.adj[i].size && !neighbourCounts(g.adj, active, i).inside,
        )
      : [];
  const [showOutside, toggleOutside] = useState(false);
  useEffect(() => toggleOutside(false), [local, cat, topic]);
  const count = edges.length;
  const reset = () => set({ local: null, cat: -1, topic: "" });
  const topics = [
    ...new Set(
      data.nodes.filter((n) => cat === -1 || n.c === cat).map((n) => n.topic),
    ),
  ].sort();

  return (
    <div className="atlas">
      <div
        className="splitSpace"
        style={{ gridTemplateColumns: ratio + "% 15px minmax(0,1fr)" }}
      >
        <div className="splitPane">
          <div className="paneTop">
            {cat !== -1 && (
              <button
                aria-label="Back one level"
                title="Back one level"
                onClick={() =>
                  set({ local: null, topic: "", cat: topic ? cat : -1 })
                }
              >
                ←
              </button>
            )}
            <select
              aria-label="Filter by subgroup"
              value={topic}
              onChange={(e) => {
                const t = e.target.value;
                set({
                  local: null,
                  topic: t,
                  cat: t ? data.nodes.find((n) => n.topic === t)!.c : cat,
                });
              }}
            >
              <option value="">
                {cat === -1
                  ? "All subgroups"
                  : "All in " + data.categories[cat]}
              </option>
              {topics.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            {(filtered || local != null) && (
              <button
                title="Reset filters"
                aria-label="Reset filters"
                onClick={reset}
              >
                <X />
              </button>
            )}
          </div>
          <Taxonomy />
        </div>
        <div
          className="divider"
          role="separator"
          aria-label="Resize panes"
          aria-orientation="vertical"
          aria-valuemin={28}
          aria-valuemax={64}
          aria-valuenow={ratio}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight")
              divide(
                Math.max(
                  28,
                  Math.min(64, ratio + (e.key === "ArrowRight" ? 2 : -2)),
                ),
              );
          }}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              const rect =
                e.currentTarget.parentElement!.getBoundingClientRect();
              divide(
                Math.max(
                  28,
                  Math.min(64, (100 * (e.clientX - rect.left)) / rect.width),
                ),
              );
            }
          }}
        >
          ⋮
        </div>
        <div className="splitPane">
          <div className="paneTop">
            {local == null ? (
              <>
                <div className="focusInfo">
                  {filtered && (
                    <span
                      className="focusName"
                      title={topic || data.categories[cat]}
                    >
                      {topic || data.categories[cat]}
                    </span>
                  )}
                  <small className="networkCount">
                    {visible.length.toLocaleString("en-US")} entries ·{" "}
                    {count.toLocaleString("en-US")} citations
                  </small>
                </div>
                {!!outsideOnly.length && (
                  <button
                    className="externalCount"
                    aria-expanded={showOutside}
                    onClick={() => toggleOutside(!showOutside)}
                  >
                    {outsideOnly.length} outside only
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  aria-label="Back to atlas"
                  title="Back to atlas"
                  onClick={() => set({ local: null })}
                >
                  <ArrowLeft />
                </button>
                <div className="focusInfo">
                  <span className="focusName" title={data.nodes[local].name}>
                    {data.nodes[local].name}
                  </span>
                  <small>
                    {filtered && scope
                      ? scope.inside +
                        " in selection · " +
                        scope.outside +
                        " outside"
                      : g.adj[local].size + " connected entries"}
                  </small>
                </div>
                <button
                  className="primary readFocused"
                  onClick={() => visit(local)}
                >
                  Read article
                </button>
              </>
            )}
          </div>
          <div className="splitGraph">
            <Network />
            {showOutside && local == null && !!outsideOnly.length && (
              <div className="outsideList panel">
                <p>
                  These entries link only to articles outside the current
                  selection. Choose one to see its full network.
                </p>
                {outsideOnly.map((i) => (
                  <button
                    key={i}
                    onClick={() => set({ local: i, selected: null })}
                  >
                    {data.nodes[i].name}
                    <span>{g.adj[i].size}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
function fadeIn(el: HTMLDivElement | null) {
  if (el && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const animation = animate(el, { opacity: [0.65, 1] }, { duration: 0.16 });
    return () => animation.cancel();
  }
}
function snapshot(
  { cat, topic, local, selected, atlasView } = useStore.getState(),
) {
  return { atlas: { cat, topic, local, selected, atlasView } };
}
function route() {
  if (["#library", "#discover"].includes(location.hash))
    history.replaceState(null, "", "#atlas");
  if (new URLSearchParams(location.search).has("race")) return 1;
  if (["#middle-ground-blend", "#middle-ground-meaning"].includes(location.hash)) return 2;
  return pageHashes.indexOf(location.hash);
}
function App() {
  useLayoutEffect(dismissOpening, []);
  const [page, go] = useState(route);
  const [modal, open] = useState(""),
    desk = useStore((s) => s.desk);
  const p = { theme: useStore((s) => s.p.theme) },
    selected = useStore((s) => s.selected),
    error = useStore((s) => s.error);
  const dark = p.theme === "dark";
  const surprise = () => visit(pick(all.filter((i) => !desk.includes(i))));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        set({ selected: null });
        open("search");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = p.theme;
    try {
      localStorage.setItem("sep-theme", p.theme);
    } catch {
      /* Storage is optional. */
    }
    (dark ? colors : ink).forEach((c, i) =>
      document.documentElement.style.setProperty("--c" + i, c),
    );
  }, [dark]);
  function navigate(i: number) {
    if (i > 0) mount(true);
    if (page !== i)
      window.history.pushState(
        i === 0 ? snapshot({ ...useStore.getState(), selected: null }) : null,
        "",
        location.pathname + (i >= 0 ? pageHashes[i] : ""),
      );
    go(i);
    set({ selected: null });
  }
  function chooseSection(i: number) {
    navigate(i === 1 ? 3 : i);
  }
  const section = page > 0 ? 1 : page;
  const [played, mount] = useState(page > 0);
  useLayoutEffect(() => {
    let restoring = false;
    let readerDepth = 0;
    function restoreRoute() {
      const i = route();
      if (i > 0) mount(true);
      go(i);
      open("");
      restoring = true;
      const state = i === 0 && history.state?.atlas;
      if (state) {
        const { desk, stack } = useStore.getState();
        set({
          ...state,
          atlasView: state.atlasView === "citations" ? "citations" : "meaning",
          stack:
            desk.includes(state.selected) && !stack.includes(state.selected)
              ? [...stack, state.selected]
              : stack,
          selected: desk.includes(state.selected) ? state.selected : null,
        });
      } else {
        set({ selected: null });
        if (i === 0) history.replaceState(snapshot(), "");
      }
      restoring = false;
    }
    restoreRoute();
    // A reader session gets one history entry, even when switching desk tabs.
    const unsubscribe = useStore.subscribe((next, prev) => {
      if (restoring || location.hash !== "#atlas") return;
      const moved =
        next.atlasView !== prev.atlasView ||
        next.cat !== prev.cat ||
        next.topic !== prev.topic ||
        next.local !== prev.local;
      if (!moved && next.selected === prev.selected) return;
      if (prev.selected != null) {
        if (
          !moved &&
          next.selected == null &&
          readerDepth === history.length &&
          history.state?.atlas?.selected != null
        ) {
          history.back();
        } else history.replaceState(snapshot(next), "");
      } else {
        history.pushState(snapshot(next), "");
        if (next.selected != null) readerDepth = history.length;
      }
    });
    window.addEventListener("popstate", restoreRoute);
    return () => {
      unsubscribe();
      window.removeEventListener("popstate", restoreRoute);
    };
  }, []);

  return (
    <div className={page === -1 ? "home" : "app desk"}>
      {page === -1 ? (
        <Suspense fallback={null}>
          <Landing navigate={chooseSection} search={() => open("search")} />
        </Suspense>
      ) : (
        <>
          <header>
            <button className="logo" onClick={() => navigate(-1)}>
              <svg
                className="atlasMark"
                aria-hidden="true"
                viewBox="0 0 36 40"
                fill="currentColor"
              >
                <g fill="none" stroke="currentColor" strokeWidth="1.9">
                  <circle cx="18" cy="11" r="10" />
                  <ellipse
                    cx="18"
                    cy="11"
                    rx="4.5"
                    ry="10"
                    transform="rotate(25 18 11)"
                  />
                  <path d="M9 7l18 8" />
                </g>
                <circle cx="18" cy="25" r="3.2" />
                <path d="M4 12q4 13 14 17 10-4 14-17h-3Q26 22 22 24l-4 5-4-5Q10 22 7 12ZM13 26h10l-2 8 8 3v2H7v-2l8-3Z" />
              </svg>
              SEP Navigator
            </button>
            <button
              className="field search"
              aria-label="Search entries"
              onClick={() => open("search")}
            >
              <Search />
              <span>Search the encyclopedia</span>
              <kbd>⌘ K</kbd>
            </button>
            <div className="tools">
              <a className="mcpLink" href="./students.html" title="Research with MCP">
                MCP
              </a>
              <button
                aria-label="Switch theme"
                title="Switch theme"
                onClick={() => save({ theme: dark ? "light" : "dark" })}
              >
                {dark ? <Sun /> : <Moon />}
              </button>
              <button
                title="About and help"
                aria-label="About and help"
                onClick={() => open("about")}
              >
                <CircleHelp />
              </button>
            </div>
          </header>
          <Dock
            theme={p.theme}
            className="deskDock"
            position="left"
            baseItemSize={40}
            panelHeight={56}
            magnification={50}
            gap={12}
            showIndicators={false}
            tiles={false}
            items={[
              ...pages.map((label, i) => {
                const Icon = icons[i];
                return {
                  label,
                  active: i === section,
                  icon: (
                    <span
                      className={
                        "tile tile" + i + (section === i ? " activeTile" : "")
                      }
                    >
                      <Icon />
                    </span>
                  ),
                  onClick: () => chooseSection(i),
                };
              }),
              { separator: true },
              {
                label: "Surprise me",
                icon: (
                  <span className="tile tile4">
                    <Dices />
                  </span>
                ),
                onClick: surprise,
              },
              ...(desk.length
                ? [
                    {
                      label: "Reading desk",
                      active: selected != null,
                      icon: (
                        <span
                          className={
                            "tile tile5" +
                            (selected != null ? " activeTile" : "")
                          }
                        >
                          <BookOpen />
                        </span>
                      ),
                      badge: desk.length,
                      onClick: toggleDesk,
                    },
                  ]
                : []),
            ]}
          />
          <nav className="phoneNav">
            {pages.map((s, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={s}
                  aria-current={section === i ? "page" : undefined}
                  onClick={() => chooseSection(i)}
                >
                  <Icon />
                  {s}
                </button>
              );
            })}
            <button onClick={surprise}>
              <Dices />
              Surprise me
            </button>
            {!!desk.length && (
              <button onClick={toggleDesk}>
                <BookOpen />
                Desk
              </button>
            )}
          </nav>
        </>
      )}
      <div className="workspace" hidden={page === -1}>
        <Suspense fallback={page === 0 ? <AtlasSkeleton /> : <p>Loading…</p>}>
          {page === 0 && (
            <div ref={fadeIn} className="surface">
              <AtlasViews>
                <Connections />
              </AtlasViews>
            </div>
          )}
          {page === 2 && (
            <div className="surface">
              <MiddleGround paused={!!modal} back={() => navigate(3)} />
            </div>
          )}
          {played && (
            <div className="surface" hidden={page !== 1 && page !== 3}>
              <Game
                picker={page === 3}
                race={() => navigate(1)}
                middle={() => navigate(2)}
              />
            </div>
          )}
        </Suspense>
      </div>
      {!!desk.length && (
        <Suspense fallback={null}>
          <Article inAtlas={page === 0} atlas={() => navigate(0)} />
        </Suspense>
      )}
      {error && (
        <div role="alert">
          Storage unavailable. Export a backup before closing.
        </div>
      )}
      <Dialog.Root open={!!modal} onOpenChange={() => open("")}>
        <Dialog.Portal>
          <Dialog.Overlay className="shade" />
          <Dialog.Content aria-describedby={undefined} className="modal panel">
            {modal === "search" ? (
              <SearchBox close={() => open("")} />
            ) : (
              <>
                <Dialog.Title>About SEP Navigator</Dialog.Title>
                <p>
                  An independent guide to the{" "}
                  <a href="https://plato.stanford.edu/archives/win2021/">
                    Winter 2021 Stanford Encyclopedia of Philosophy
                  </a>
                  . The atlas reflects that snapshot, including its links.
                </p>
                <p>
                  Atlas opens on Meaning, a 3D map of articles by similarity.
                  Switch to Connections to explore citations. Choose a
                  discipline on the radial tree, then a topic, or use the
                  subgroup menu. Drag a node to pull its neighbours along. Let
                  go to watch the cluster settle. Click a node to explore its
                  neighbours in the same pane. Choose Read article to open the
                  selected entry. Pin a window to compare it with the next
                  article on desktop. The desk holds four articles. Use the
                  taskbar to switch windows, restore them or close them
                  together. Reading desk hides or restores the whole group.
                  Larger squares have more incoming links. Drag when zoomed, or
                  filter by discipline. Select an entry to read, save, take
                  notes or follow its connections.
                </p>
                <p>
                  Use ⌘K or Ctrl K to search. Open Games to race through citations
                  in Speedrun or find the 3D midpoint in Middle Ground.
                </p>
                <p>
                  Notes and bookmarks stay in this browser. Open search to find
                  saved articles.
                </p>
                <Backup />
                <div className="actions">
                  <a className="btn outlineBtn" href="./students.html">
                    Research agents · MCP <ArrowUpRight />
                  </a>
                  <a className="btn outlineBtn" href="./classic.html">
                    Classic app
                  </a>
                  <Button onClick={() => open("")}>Close</Button>
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
// Start loading the cover and the data together. Never hold the page for the animation.
const archive = fetch("./atlas.json").then(async (response) => {
  if (!response.ok) throw Error("Archive unavailable");
  load(await response.json());
  await restore();
});
Promise.all([archive, route() === -1 ? loadLanding() : null])
  .then(() => root.render(<App />))
  .catch(() => {
    dismissOpening();
    root.render(
      <div className="loading">
        <button onClick={() => location.reload()}>
          Atlas unavailable. Retry
        </button>
      </div>,
    );
  });
