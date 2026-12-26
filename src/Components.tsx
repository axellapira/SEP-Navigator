import { useEffect, useState } from "react";

type Match = [string, number];
type Component = {
  pc: number;
  unit: number;
  values: number[];
  variance: number;
  poles: [Match[], Match[]][];
};

const pages = new Map<number, Promise<Component[]>>();
function component(pc: number) {
  const index = Math.floor((pc - 1) / 16);
  let page = pages.get(index);
  if (!page) {
    page = fetch("./pca/" + index + ".json")
      .then((r) => {
        if (!r.ok) throw Error("Missing components");
        return r.json();
      })
      .catch((e) => {
        pages.delete(index);
        throw e;
      });
    pages.set(index, page);
    if (pages.size > 10) pages.delete(pages.keys().next().value!);
  }
  return page.then((rows) => rows[(pc - 1) % 16]);
}

export function useComponents(enabled: boolean) {
  const [ids, setIds] = useState([1, 2, 3]);
  const [loaded, setLoaded] = useState<Component[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setFailed(false);
    Promise.all(ids.map(component)).then(
      (items) => {
        if (live) setLoaded(items);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [enabled, ids]);
  function select(k: number, n: number) {
    if (n === ids[k]) return;
    const next = [...ids];
    const j = ids.indexOf(n);
    if (j >= 0) next[j] = ids[k];
    next[k] = n;
    setIds(next);
  }
  const components =
    enabled && loaded.every((v, k) => v.pc === ids[k]) && loaded.length === 3
      ? loaded
      : null;
  return {
    ids,
    select,
    components,
    last: loaded.length === 3 ? loaded : null,
    failed,
    retry: () => setIds([...ids]),
    reset: () => setIds([1, 2, 3]),
  };
}

const pct = (n: number) => (100 * n).toFixed(n < 0.001 ? 4 : 2) + "%";
export function ComponentPanel({
  state,
  count,
}: {
  state: ReturnType<typeof useComponents>;
  count: number;
}) {
  const { ids, select, components, failed, retry } = state;
  const [compact, collapse] = useState(false);
  const [more, showMore] = useState(false);
  return (
    <div className="pcPanel">
      <div className="pcSummary">
        <button aria-expanded={!compact} onClick={() => collapse(!compact)}>
          {compact ? "Edit axes" : "Hide axes"}
        </button>
        <span aria-live="polite">
          {failed ? (
            <button onClick={retry}>Loading failed · Retry</button>
          ) : components && compact ? (
            ids.map((id, k) => "XYZ"[k] + " · PC " + id).join("   /   ")
          ) : components ? (
            pct(components.reduce((n, c) => n + c.variance, 0)) +
            " of variance · 100,000 terms"
          ) : (
            <span
              className="skeletonBar"
              role="status"
              aria-label="Loading components"
            />
          )}
        </span>
        {!compact && (
          <>
            <button aria-expanded={more} onClick={() => showMore(!more)}>
              {more ? "Hide matches" : "All matches & scores"}
            </button>
            <button onClick={state.reset}>Reset PCs</button>
          </>
        )}
      </div>
      {!compact && (
        <div className="pcAxes">
          {ids.map((id, k) => {
            const axis = "XYZ"[k],
              pc = components?.[k];
            return (
              <div key={axis} className="pcAxis">
                <div className="pcSelect">
                  <label>
                    {axis} · PC{" "}
                    <input
                      key={id}
                      aria-label={axis + " principal component"}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={count}
                      defaultValue={id}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                          e.preventDefault();
                          const value = id + (e.key === "ArrowUp" ? 1 : -1);
                          if (value >= 1 && value <= count) {
                            select(k, value);
                            const parent = e.currentTarget.parentElement;
                            requestAnimationFrame(() =>
                              parent?.querySelector("input")?.focus(),
                            );
                          }
                        }
                        if (e.key === "Enter") e.currentTarget.blur();
                        if (e.key === "Escape") {
                          e.currentTarget.value = String(id);
                          e.currentTarget.blur();
                        }
                      }}
                      onBlur={(e) => {
                        const n = e.target.valueAsNumber;
                        if (Number.isInteger(n) && n >= 1 && n <= count)
                          select(k, n);
                        else e.target.value = String(id);
                      }}
                    />
                  </label>
                  <button
                    aria-label={"Previous " + axis + " component"}
                    disabled={id === 1}
                    onClick={() => select(k, id - 1)}
                  >
                    −
                  </button>
                  <button
                    aria-label={"Next " + axis + " component"}
                    disabled={id === count}
                    onClick={() => select(k, id + 1)}
                  >
                    +
                  </button>
                  <span>{pc && pct(pc.variance)}</span>
                </div>
                {pc?.poles.map((groups, j) => (
                  <div className="pcPole" key={j}>
                    <b>
                      {j ? "+" : "−"}
                      {axis}
                    </b>
                    <div>
                      {groups.map((group, g) => (
                        <div key={g}>
                          {group.slice(0, more ? 4 : 1).map(([term, score]) => (
                            <div key={term}>
                              <span>{term}</span>
                              {more && (
                                <em>{(j ? score : -score).toFixed(3)}</em>
                              )}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
      {!compact && more && (
        <p>
          Enter a PC from 1 to {count.toLocaleString("en-US")}. Choosing an
          occupied component swaps the axes. Each end lists the four closest
          words and four closest phrases by signed cosine with the component.
          Signs indicate direction. Higher component numbers capture less
          variation and can reflect noise.
        </p>
      )}
    </div>
  );
}
