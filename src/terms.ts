import { useEffect, useState } from "react";
import { normalize } from "./graph.mjs";

export const word = (s: string) => "term:" + s;
export const isWord = (d: unknown): d is `term:${string}` =>
  typeof d === "string" && d.startsWith("term:");
async function get(path: string) {
  const r = await fetch("./terms/" + path);
  if (!r.ok) throw Error("Missing term index");
  return r;
}
async function vocabulary() {
  const labels: string[] = await (await get("index.json")).json();
  const ids = new Map(labels.map((s, i) => [s.toLowerCase(), i]));
  const keys = labels.map(normalize);
  function search(q: string) {
    const query = normalize(q);
    if (!query) return [];
    const exact = ids.get(q.toLowerCase().trim());
    const prefix: number[] = [],
      partial: number[] = [];
    for (let i = 0; i < keys.length && prefix.length < 10; i++) {
      if (i === exact) continue;
      if (keys[i].startsWith(query)) prefix.push(i);
      else if (partial.length < 6 && keys[i].includes(query)) partial.push(i);
    }
    return [...(exact === undefined ? [] : [exact]), ...prefix, ...partial]
      .slice(0, 10)
      .map((i) => word(labels[i]));
  }
  return { search, ids };
}
type Vocabulary = Awaited<ReturnType<typeof vocabulary>>;
let index: Promise<Vocabulary> | undefined;
const cache = new Map<number, Promise<DataView>>();
async function scores(v: Vocabulary, key: string, count: number) {
  const id = v.ids.get(key.slice(5).toLowerCase());
  if (id === undefined) throw Error("Unknown term");
  const page = Math.floor(id / 64);
  let request = cache.get(page);
  if (!request) {
    request = get(page + ".bin")
      .then((r) => r.arrayBuffer())
      .then((bytes) => {
        if (
          bytes.byteLength !==
          Math.min(64, v.ids.size - page * 64) * count * 2
        )
          throw Error("Invalid term page");
        return new DataView(bytes);
      })
      .catch((e) => {
        cache.delete(page);
        throw e;
      });
    cache.set(page, request);
    if (cache.size > 12) cache.delete(cache.keys().next().value!);
  }
  const view = await request;
  return Array.from(
    { length: count },
    (_, i) => view.getInt16(((id % 64) * count + i) * 2, true) / 10000,
  );
}

export function useTerms(enabled: boolean, values: unknown[], count: number) {
  const [vocab, setVocab] = useState<Vocabulary>();
  const [rows, setRows] = useState(new Map<string, number[]>());
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    fail(false);
    const load = async () => {
      const v = await (index ??= vocabulary().catch((e) => {
        index = undefined;
        throw e;
      }));
      if (!live) return;
      setVocab(v);
      const selected = await Promise.all(
        values
          .filter(isWord)
          .map(async (key) => [key, await scores(v, key, count)] as const),
      );
      if (live) setRows(new Map(selected));
    };
    load().catch(() => {
      if (live) fail(true);
    });
    return () => {
      live = false;
    };
  }, [enabled, values, count, attempt]);
  return { vocab, rows, failed, retry: () => retry(attempt + 1) };
}
