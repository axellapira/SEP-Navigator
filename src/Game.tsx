import { useEffect, useState, useMemo } from "react";
import { Field, type RaceField } from "./Network";
import "./race.css";
import Games from "./Games";

import { all, data, g, save, useStore, visit } from "./store";
import { challenge, normalize } from "./graph.mjs";
import { Button } from "./ui";

const hops = (n: number) => n + (n === 1 ? " hop" : " hops");
const clock = (s: number) =>
  Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
const name = (i: number) => data.nodes[i].name;

const params = new URLSearchParams(location.search);
const pair = (params.get("race") || "").split(",");
function initialExclusions() {
  if (params.has("exclude"))
    return data.categories.flatMap((c, i) =>
      params.getAll("exclude").includes(c) ? [i] : [],
    );
  // Old links listed the allowed disciplines instead.
  if (params.get("lock") !== "1") return [];

  const cats = (params.get("cats") || "").split("|").map((s) => {
    try {
      return decodeURIComponent(s).trim();
    } catch {
      return "";
    }
  });
  return data.categories.some((c) => cats.includes(c))
    ? data.categories.flatMap((c, i) => (cats.includes(c) ? [] : [i]))
    : [];
}
const pool = all.filter(
  (i) => data.nodes[i].incoming >= 5 && name(i).length <= 40,
);
function newPair(excluded: number[], avoid: number[] = []): [number, number] {
  const candidates = pool.filter((i) => !avoid.includes(i));
  const allowed = (i: number) => !excluded.includes(data.nodes[i].c);
  const path = challenge(
    candidates,
    (from: number, to: number) => g.path(from, to, allowed),
    3,
  );
  if (path.length > 1) return [path[0], path[path.length - 1]];
  // Even with every intermediate discipline excluded, direct citations are valid.
  const direct = data.edges.filter(
    ([from, to]) => from !== to && !avoid.includes(from) && !avoid.includes(to),
  );
  return direct[Math.floor(Math.random() * direct.length)];
}
export default function Game({
  picker,
  race,
  middle,
}: {
  picker: boolean;
  race: () => void;
  middle: () => void;
}) {
  const [excluded, exclude] = useState<number[]>(initialExclusions);
  const [[a, b], setPair] = useState<[number, number]>(() => {
    const from = g.ids.get(pair[0]),
      to = g.ids.get(pair[1]);
    return from != null && to != null && from !== to
      ? [from, to]
      : newPair(excluded);
  });
  const [trail, move] = useState<number[]>([]),
    [begun, begin] = useState(0),
    [finish, stop] = useState(0),
    [now, tick] = useState(0);
  const [hint, help] = useState(-1),
    [assisted, assist] = useState(false),
    [copied, copy] = useState(false);
  const [preview, inspect] = useState(-1),
    [query, search] = useState("");
  const [personalBest, record] = useState(false);
  const p = useStore((s) => s.p);
  const current = trail.at(-1) ?? a;
  const moves = Math.max(0, trail.length - 1);
  const won = current === b && !!finish;
  const allowed = (i: number) => !excluded.includes(data.nodes[i].c);
  const route = (i: number, j: number): number[] =>
    g.path(i, j, (k: number) => k === a || allowed(k));
  const optimal = useMemo(() => route(a, b), [a, b, excluded]);
  const next = useMemo(() => route(current, b), [current, a, b, excluded]);
  const previous = trail.at(-2);
  const change = useMemo(
    () => (previous == null ? 0 : route(previous, b).length - next.length),
    [previous, a, b, excluded, next],
  );
  const options = useMemo(() => {
    const choices: number[] = [...g.adj[current]].filter(
      (i) => i === a || i === b || allowed(i),
    );
    return choices.sort(
      (u, v) =>
        Number(v === b) - Number(u === b) ||
        Number(v === hint) - Number(u === hint) ||
        Number(trail.includes(u)) - Number(trail.includes(v)) ||
        name(u).localeCompare(name(v)),
    );
  }, [current, a, b, excluded, hint, trail]);
  const filtered = useMemo(() => {
    const term = normalize(query);
    return term
      ? options.filter((i) => normalize(name(i)).includes(term))
      : options;
  }, [options, query]);
  const goal = options.includes(b);
  const seconds = Math.floor(((finish || now) - begun) / 1000);
  const q = new URLSearchParams({
    race: data.nodes[a].id + "," + data.nodes[b].id,
    lock: "0",
  });
  for (const i of excluded) q.append("exclude", data.categories[i]);
  // Keep the old points records separate from shortest-route times.
  const key = "fastest:" + q.toString();
  const best = p.bests[key];

  useEffect(() => {
    if (!begun || finish) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [begun, finish]);

  function shuffle() {
    setPair(newPair(excluded, [a, b]));
    copy(false);
  }
  function clearStep() {
    inspect(-1);
    search("");
    help(-1);
  }
  function reset() {
    clearStep();
    begin(0);
    stop(0);
    tick(0);
    move([]);
    assist(false);
    record(false);
    copy(false);
  }
  function play() {
    if (optimal.length < 2) return;
    if (picker) race();
    reset();
    const time = Date.now();
    begin(time);
    tick(time);
    move([a]);
  }
  function step(i: number) {
    if (!options.includes(i) || finish) return;
    clearStep();
    move([...trail, i]);
    if (i !== b) return;
    const t = Date.now();
    stop(t);
    const elapsed = Math.floor((t - begun) / 1000);
    const improved =
      !assisted &&
      moves + 1 === optimal.length - 1 &&
      (best == null || elapsed < best);
    record(improved);
    save({
      wins: p.wins + 1,
      bests: improved ? { ...p.bests, [key]: elapsed } : p.bests,
    });
  }
  async function share() {
    if (won) {
      q.set("c", String(moves));
      q.set("t", String(seconds));
      if (assisted) q.set("hint", "1");
    }
    const url = location.origin + location.pathname + "?" + q + "#speedrun";
    const message = won
      ? `SEP Speedrun · ${name(a)} → ${name(b)}
${hops(moves)} in ${clock(seconds)}${assisted ? " with hints" : ""}
${url}`
      : url;
    try {
      await navigator.clipboard.writeText(message);
      copy(true);
    } catch {
      prompt("Copy your challenge", message);
    }
  }
  const shareButton = (
    <Button variant="ghost" onClick={share}>
      {copied ? "Copied" : "Share challenge"}
    </Button>
  );
  if (!begun || picker)
    return (
      <Games
        key={picker ? "picker" : "setup"}
        initial={picker ? null : "speed"}
        middle={middle}
      >
        {begun ? (
          <div className="raceResume">
            <p>
              {name(a)} → {name(b)}
            </p>
            <Button variant="default" onClick={race}>
              {finish ? "View result" : "Resume race"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                reset();
                shuffle();
              }}
            >
              New race
            </Button>
          </div>
        ) : (
          <div className="raceSetup">
            <section className="raceCard" aria-label="Race route">
              <div className="matchup">
                <div>
                  <small>Start</small>
                  <h2>{name(a)}</h2>
                </div>
                <div>
                  <small>Target</small>
                  <h2>{name(b)}</h2>
                </div>
              </div>
              {optimal.length > 1 && (
                <div className="course raceCourse" aria-hidden="true">
                  {optimal.map((id) => (
                    <span key={id} />
                  ))}
                </div>
              )}
              <p className="racePar" aria-live="polite">
                {optimal.length < 2
                  ? "No route available. Shuffle or clear exclusions."
                  : "Shortest route · " + hops(optimal.length - 1)}
                {best != null && " · Best " + clock(best)}
                {params.has("c") &&
                  params.getAll("exclude").join("|") ===
                    q.getAll("exclude").join("|") &&
                  pair[0] === data.nodes[a].id &&
                  pair[1] === data.nodes[b].id &&
                  " · Shared result " +
                    hops(Number(params.get("c"))) +
                    " in " +
                    clock(Number(params.get("t"))) +
                    (params.has("hint") ? " with hints" : "")}
              </p>
              <details className="raceFilters">
                <summary>
                  Exclude disciplines
                  {excluded.length ? " (" + excluded.length + ")" : ""}
                </summary>
                <p>Applies to the articles between start and target.</p>
                <div>
                  {data.categories.map((c, i) => (
                    <label key={c}>
                      <input
                        type="checkbox"
                        checked={excluded.includes(i)}
                        onChange={() => {
                          exclude(
                            excluded.includes(i)
                              ? excluded.filter((x) => x !== i)
                              : [...excluded, i].sort((x, y) => x - y),
                          );
                          copy(false);
                        }}
                      />
                      {c}
                    </label>
                  ))}
                </div>
                {excluded.length > 0 && (
                  <button
                    onClick={() => {
                      exclude([]);
                      copy(false);
                    }}
                  >
                    Clear exclusions
                  </button>
                )}
              </details>
              <div className="actions">
                <Button
                  className="startRace"
                  variant="default"
                  onClick={play}
                  disabled={optimal.length < 2}
                >
                  Start race
                </Button>
                <Button variant="ghost" onClick={shuffle}>
                  Shuffle
                </Button>
                {shareButton}
              </div>
              {p.wins > 0 && (
                <small className="raceRecord">
                  {p.wins} {p.wins === 1 ? "win" : "wins"}
                </small>
              )}
            </section>
          </div>
        )}
      </Games>
    );
  if (finish) {
    const perfect = won && moves === optimal.length - 1;
    return (
      <main className="raceResult">
        <h1>
          {perfect
            ? "Perfect route!"
            : won
              ? "Target reached"
              : "Route revealed"}
        </h1>
        <p>
          {hops(moves)} in {clock(seconds)}
          {assisted ? " · With hints" : personalBest ? " · Personal best" : ""}
        </p>
        <div className="actions">
          <Button variant="default" onClick={play}>
            Retry
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              reset();
              shuffle();
            }}
          >
            New race
          </Button>
          {shareButton}
        </div>
        {(perfect ? [trail] : [trail, optimal]).map((path, n) => (
          <section className="racePath" key={n}>
            <h2>
              {n ? "Shortest route" : "Your route"} · {hops(path.length - 1)}
            </h2>
            <ol>
              {path.map((id, k) => (
                <li key={k}>
                  <button onClick={() => visit(id)}>{name(id)}</button>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </main>
    );
  }
  return (
    <div className="raceBoard">
      <div className="raceHead">
        <div className="raceEndpoints">
          <div>
            <small>Now</small>
            <strong title={name(current)}>{name(current)}</strong>
          </div>

          <div>
            <small>Target</small>
            <strong title={name(b)}>{name(b)}</strong>
          </div>
        </div>
        <div className="raceStats">
          <time>{clock(seconds)}</time>
          <span>{hops(moves)}</span>
          <small>Shortest route · {hops(optimal.length - 1)}</small>
          <button onClick={() => stop(Date.now())}>Give up</button>
        </div>
      </div>
      <div className="raceGuide">
        {moves ? (
          <ol className="raceTrail" aria-label="Your route">
            {trail.slice(-4).map((id, index) => (
              <li key={index} title={name(id)}>
                {name(id)}
              </li>
            ))}
          </ol>
        ) : (
          <span>
            {goal
              ? "Select the gold target to finish."
              : "Choose a connected article on the map or in the list."}
          </span>
        )}
        <strong aria-live="polite">
          {goal ? (
            "Target in reach"
          ) : (
            <>
              {moves > 0 &&
                (change > 0
                  ? "Closer · "
                  : change < 0
                    ? "Farther · "
                    : "Same distance · ")}
              {hops(next.length - 1)} away
            </>
          )}
        </strong>
      </div>
      <div className="distanceMeter" aria-hidden="true">
        {optimal.slice(1).map((id, i) => (
          <span
            key={id}
            className={i < optimal.length - next.length ? "earned" : ""}
          />
        ))}
      </div>
      <div className="raceBody">
        <div className="raceMap atlas">
          <RaceMap
            key={moves}
            current={current}
            options={options}
            target={b}
            hint={hint}
            preview={preview}
            label={name}
            choose={step}
            trail={trail}
          />
          <div className="raceTools">
            <Button
              variant="ghost"
              disabled={!moves}
              onClick={() => {
                clearStep();
                move(trail.slice(0, -1));
              }}
            >
              Back
            </Button>
            <Button
              variant="ghost"
              disabled={hint !== -1 || goal}
              title="Show a shortest next step. Assisted races don’t set records."
              onClick={() => {
                search("");
                help(next[1]);
                assist(true);
              }}
            >
              Hint
            </Button>
          </div>
        </div>
        <div className="raceList">
          <div className="line">
            <b>
              {goal
                ? "Select the target to finish"
                : "Choose your next article"}
            </b>
          </div>
          <label className="field">
            <input
              aria-label="Filter connections"
              placeholder={"Search " + options.length + " connections"}
              value={query}
              onKeyDown={(e) => {
                if (e.key === "Enter" && filtered.length === 1)
                  step(filtered[0]);
                if (e.key === "Escape") search("");
              }}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="choices" key={moves + "-" + hint}>
            {filtered.map((i) => (
              <button
                className={i === b || i === hint ? "primary" : ""}
                key={i}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") inspect(i);
                }}
                onPointerLeave={() => inspect(-1)}
                onFocus={() => inspect(i)}
                onBlur={() => inspect(-1)}
                onClick={() => step(i)}
              >
                <span>
                  {name(i)}
                  {trail.includes(i) && <small>Visited</small>}
                  {(i === b || i === hint) && (
                    <small>{i === b ? "Finish here" : "Suggested hop"}</small>
                  )}
                </span>
              </button>
            ))}
            {!filtered.length && <p>No matching connection.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function RaceMap(props: RaceField) {
  // Remounted only on a hop. Timer, hints and hover leave physics alone.
  const selection = useMemo(() => {
    const pool = [props.current, ...props.options],
      active = new Set(pool);
    return {
      pool,
      active,
      local: props.current,
      edges: data.edges.filter(([a, b]) => active.has(a) && active.has(b)),
    };
  }, [props.current]);
  return <Field {...selection} race={props} />;
}
