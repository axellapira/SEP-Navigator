import { useMemo } from "react";
import { create } from "zustand";
import { graph } from "./graph.mjs";
export type Article = {
  id: string;
  name: string;
  author: string;
  words: string;
  topic: string;
  c: number;
  incoming: number;
  pos: number[];
};
export type Data = {
  categories: string[];
  nodes: Article[];
  edges: [number, number][];
};
export let data: Data;
export let g: ReturnType<typeof graph>;
export let all: number[];
export function load(d: Data) {
  data = d;
  g = graph(d);
  all = d.nodes.map((_, i) => i);
}
export const colors = ["#65dccc", "#b395ff", "#70b4ff", "#ff947f", "#f2c46b"];
export const ink = ["#007668", "#7044bb", "#165db2", "#b63e2e", "#935c05"];
export const today = () => new Date().toISOString().slice(0, 10);
export const day = () => Math.floor(Date.now() / 86400000);
export type Profile = {
  saved: string[];
  visited: string[];
  notes: Record<string, string>;
  lists: Record<string, string[]>;
  dates: Record<string, string[]>;
  wins: number;
  bests: Record<string, number>;
  theme: "light" | "dark";
  intro: boolean;
};
function read(key: string, fallback: any) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
const initial: Profile = {
  saved: read("sep-saved-v1", []),
  visited: read("sep-read-v1", []),
  notes: {},
  lists: {},
  dates: {},
  wins: 0,
  bests: {},
  theme: "light",
  intro: true,
};
export function validate(p: Profile) {
  const ids = (a: unknown) => Array.isArray(a) && a.every((v) => g.ids.has(v));
  const obj = (x: unknown) => !!x && typeof x === "object" && !Array.isArray(x);
  if (
    !obj(p) ||
    !ids(p.saved) ||
    !ids(p.visited) ||
    !obj(p.notes) ||
    !Object.entries(p.notes).every(
      ([k, v]) => g.ids.has(k) && typeof v === "string",
    ) ||
    ![p.dates, p.lists].every((o) => obj(o) && Object.values(o).every(ids)) ||
    !obj(p.bests) ||
    !Object.values(p.bests).every((n) => Number.isFinite(n) && n >= 0) ||
    !Number.isSafeInteger(p.wins) ||
    p.wins < 0 ||
    !["light", "dark"].includes(p.theme) ||
    typeof p.intro !== "boolean"
  )
    throw Error("Invalid backup");
  return p;
}
type State = {
  p: Profile;
  selected: number | null;
  desk: number[];
  stack: number[];
  pinned: number | null;
  atlasView: "citations" | "meaning";
  local: number | null;
  cat: number;
  topic: string;

  error: boolean;
};
export const useStore = create<State>(() => ({
  p: read("atlas-v1", initial),
  selected: null,
  desk: [],
  stack: [],
  pinned: null,
  atlasView: "meaning",
  local: null,
  cat: -1,
  topic: "",

  error: false,
}));
export const set = useStore.setState;
let db: IDBDatabase | undefined;
// Keep the original app's keys intact. If IndexedDB is unavailable, keep
// using local storage and expose any failed write to the user.
export async function restore() {
  try {
    const stored = await new Promise<Profile | undefined>((resolve, reject) => {
      const request = indexedDB.open("sep-navigator", 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("library");
      request.onerror = request.onblocked = () => reject();
      request.onsuccess = () => {
        const connection = request.result;
        const get = connection
          .transaction("library")
          .objectStore("library")
          .get("profile");
        get.onerror = () => reject();
        get.onsuccess = () => {
          db = connection;
          resolve(get.result);
        };
      };
    });
    if (stored) set({ p: validate(stored) });
    else save({});
  } catch {
    db = undefined;
  }
}
export function save(change: Partial<Profile>) {
  const p = { ...useStore.getState().p, ...change };
  set({ p });
  try {
    if (db) {
      const tx = db.transaction("library", "readwrite");
      tx.onabort = () => set({ error: true });
      tx.oncomplete = () => set({ error: false });
      tx.objectStore("library").put(p, "profile");
    } else {
      localStorage.setItem("atlas-v1", JSON.stringify(p));
      set({ error: false });
    }
  } catch {
    set({ error: true });
  }
}
export function visit(i: number) {
  const id = data.nodes[i].id,
    { p } = useStore.getState();
  const add = (a: string[]) => [id, ...a.filter((x) => x !== id)];
  save({
    visited: add(p.visited),
    dates: { ...p.dates, [today()]: add(p.dates[today()] ?? []) },
  });
  const { desk, pinned, stack } = useStore.getState();
  const tabs = desk.includes(i) ? desk : [i, ...desk];
  if (tabs.length > 4) tabs.splice(tabs.at(-1) === pinned ? 3 : 4, 1);
  set({
    selected: i,
    desk: tabs,
    stack: [...stack.filter((j) => tabs.includes(j) && j !== i), i],
  });
}
// Keep window order separate from article identity so raising a window
// never moves its iframe in the DOM and reloads the reader.
export function raiseWindow(i: number) {
  const { stack } = useStore.getState();
  set({ stack: [...stack.filter((j) => j !== i), i], selected: i });
}
export function toggleDesk() {
  const { selected, desk, stack } = useStore.getState();
  if (selected != null) return set({ selected: null });
  const order = [...desk.filter((i) => !stack.includes(i)).reverse(), ...stack];
  set({ stack: order, selected: order.at(-1) ?? null });
}
export function dismissWindow(i: number, close = false) {
  const { desk, stack, pinned, selected } = useStore.getState();
  const next = stack.filter((j) => j !== i);
  set({
    desk: close ? desk.filter((j) => j !== i) : desk,
    stack: next,
    pinned: pinned === i ? null : pinned,
    selected: selected === i ? (next.at(-1) ?? null) : selected,
  });
}
export function toggle(a: string[], id: string) {
  return a.includes(id) ? a.filter((x) => x !== id) : [id, ...a];
}
export const pick = (pool: number[]) =>
  pool[Math.floor(Math.random() * pool.length)];
export const byId = (ids: string[]): number[] =>
  ids.map((id) => g.ids.get(id)).filter((i) => i != null);

// Following a citation across branches keeps the current depth of the radial tree.
export function focusEntry(i: number) {
  const { cat, topic } = useStore.getState();
  const n = data.nodes[i];
  set({
    atlasView: "citations",
    local: i,
    selected: null,
    cat: cat === -1 ? -1 : n.c,
    topic: topic ? n.topic : "",
  });
}

export function useSelection(includeLocal = true) {
  const cat = useStore((s) => s.cat),
    topic = useStore((s) => s.topic),
    local = useStore((s) => (includeLocal ? s.local : null));

  return useMemo(() => {
    const pool = all.filter((i) =>
      local != null
        ? i === local || g.adj[local].has(i)
        : (cat === -1 || data.nodes[i].c === cat) &&
          (!topic || data.nodes[i].topic === topic),
    );
    const active = new Set(pool);
    const edges = data.edges.filter(([a, b]) => active.has(a) && active.has(b));
    return { pool, edges, active, local };
  }, [cat, topic, local]);
}
