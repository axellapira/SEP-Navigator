import {
  CalendarDays,
  FastForward,
  Mountain,
  EyeOff,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import { Field, type RaceField } from "./Network";
import { Star, Search, ArrowRight } from "lucide-react";
import "./race.css";
import Lightning from "./Lightning";
import {
  Zap,
  Flag,
  Lightbulb,
  Share2,
  Timer,
  Undo2,
  Play,
  Shuffle,
} from "lucide-react";
import { all, data, g, day, save, useStore, visit } from "./store";
import { challenge, random } from "./graph.mjs";
import { Button, Picker } from "./ui";
const modes = [
  { title: "Daily", description: "One route for everyone", Icon: CalendarDays },
  { title: "Sprint", description: "A short dash", Icon: FastForward },
  { title: "Expert", description: "Longer routes", Icon: Mountain },
  { title: "Blind", description: "Hidden article titles", Icon: EyeOff },
  {
    title: "Custom",
    description: "Choose both entries",
    Icon: SlidersHorizontal,
  },
];
function Course({ hops }: { hops: number }) {
  if (hops < 1) return null;
  return (
    <div className="course" aria-label={hops + " hops to par"}>
      {Array.from({ length: hops + 1 }, (_, k) => (
        <span key={k}>
          {k === 0 ? <Play fill="currentColor" /> : k === hops ? <Flag /> : "?"}
        </span>
      ))}
    </div>
  );
}
const params = new URLSearchParams(location.search);
const pair = (params.get("race") || "").split(",");
function initialCats() {
  const cats = (params.get("cats") || "").split("|").map((s) => {
    try {
      return decodeURIComponent(s).trim();
    } catch {
      return "";
    }
  });
  return data.categories.flatMap((c, i) => (cats.includes(c) ? [i] : []));
}
export default function Game() {
  const [lightning, arcade] = useState(false);
  const [cats, filter] = useState<number[]>(initialCats),
    [lock, restrict] = useState(params.get("lock") === "1");
  const [mode, select] = useState(
    params.get("blind") ? "Blind" : params.has("race") ? "Custom" : "Daily",
  );
  const [daily] = useState<number[]>(() =>
    challenge(
      all.filter(
        (i) => data.nodes[i].incoming >= 8 && data.nodes[i].name.length <= 30,
      ),
      g.path,
      4,
      random(day()),
    ),
  );
  const [a, start] = useState<number>(g.ids.get(pair[0]) ?? daily[0]),
    [b, end] = useState<number>(g.ids.get(pair[1]) ?? daily.at(-1));
  const [trail, move] = useState<number[]>([]),
    [begun, begin] = useState(0),
    [finish, stop] = useState(0),
    [now, tick] = useState(0);
  const [penalty, add] = useState(0),
    [hint, help] = useState(-1),
    [revealed, reveal] = useState<number[]>([]),
    [signal, notify] = useState(""),
    [copied, copy] = useState("");
  const [preview, inspect] = useState(-1),
    [query, search] = useState("");
  const [history, back] = useState<number[]>([]);
  const [moves, count] = useState(0),
    [best, record] = useState<number>();
  const p = useStore((s) => s.p);
  const allowed = (i: number) => !cats.length || cats.includes(data.nodes[i].c);
  const route = (i: number, j: number): number[] =>
    g.path(i, j, (k: number) => k === a || !lock || allowed(k));
  const current = trail.at(-1) ?? a,
    optimal = useMemo(() => route(a, b), [a, b, lock, cats]),
    next = useMemo(() => route(current, b), [current, a, b, lock, cats]);
  const blind = mode === "Blind",
    won = current === b && !!finish;
  const name = (i: number) => data.nodes[i].name;
  const q = new URLSearchParams({
    race: data.nodes[a].id + "," + data.nodes[b].id,
    lock: lock ? "1" : "0",
  });
  if (cats.length)
    q.set(
      "cats",
      cats.map((i) => encodeURIComponent(data.categories[i])).join("|"),
    );
  if (blind) q.set("blind", "1");
  const key = q.toString();
  const seconds = Math.floor(((finish || now) - begun) / 1000) + penalty;
  const score = Math.max(
    1,
    1000 - (moves - optimal.length + 1) * 90 - seconds * 2,
  );
  useEffect(() => {
    if (!begun || finish) return;
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [begun, finish]);
  function roll(difficulty = mode) {
    const pool = all.filter(allowed);
    const r = challenge(
      pool,
      route,
      difficulty === "Sprint" ? 2 : difficulty === "Expert" ? 6 : 4,
    );
    if (!r.length) {
      notify("Try more disciplines.");
      return;
    }
    notify("");
    start(r[0]);
    end(r.at(-1));
  }
  function reset() {
    inspect(-1);
    search("");
    back([]);
    stop(0);
    move([]);
    begin(0);
    add(0);
    help(-1);
    reveal([]);
    notify("");
    count(0);
    copy("");
  }
  function play() {
    reset();
    const time = Date.now();
    begin(time);
    tick(time);
    move([a]);
    record(p.bests[key]);
  }
  function step(i: number, retrace = false) {
    if (!g.adj[current].has(i) || (lock && i !== a && i !== b && !allowed(i)))
      return;
    inspect(-1);
    search("");
    back(retrace ? history.slice(0, -1) : [...history, current]);
    const len = route(i, b).length;
    notify(
      len < next.length
        ? "Warmer ↑"
        : len > next.length
          ? "Colder ↓"
          : "Same distance",
    );
    move([...trail, i]);
    count(moves + 1);
    help(-1);
    reveal([]);
    if (i === b) {
      const t = Date.now();
      stop(t);
      const result = Math.max(
        1,
        1000 -
          (moves + 2 - optimal.length) * 90 -
          (Math.floor((t - begun) / 1000) + penalty) * 2,
      );
      save({
        wins: p.wins + 1,
        bests: { ...p.bests, [key]: Math.max(result, p.bests[key] || 0) },
      });
    }
  }
  async function share() {
    if (won) {
      q.set("c", String(moves));
      q.set("t", String(seconds));
    }
    const url = location.origin + location.pathname + "?" + q;
    const message = won
      ? "SEP Speedrun · " +
        score +
        " pts · " +
        moves +
        " hops in " +
        seconds +
        "s\n" +
        trail
          .map((i) => ["🟩", "🟪", "🟦", "🟥", "🟨"][data.nodes[i].c])
          .join("") +
        "\n" +
        url
      : url;
    try {
      await navigator.clipboard.writeText(message);
      copy("Copied!");
    } catch {
      prompt("Copy your challenge", message);
    }
  }
  const shareButton = (
    <Button onClick={share}>
      <Share2 />
      {copied || "Share challenge"}
    </Button>
  );
  const stars = won
    ? moves <= optimal.length - 1
      ? 3
      : moves <= optimal.length + 1
        ? 2
        : moves <= optimal.length + 4
          ? 1
          : 0
    : 0;
  if (lightning) return <Lightning leave={() => arcade(false)} />;
  if (!begun)
    return (
      <main className="raceSetup">
        <div className="raceMast">
          <h1>Speedrun</h1>
          <div className="raceRecord">
            <Flag /> {p.wins} {p.wins === 1 ? "win" : "wins"}
          </div>
        </div>
        <p>
          Race from one article to another using only citation links. Match par
          for three stars.
        </p>
        <div className="courseLayout">
          <div className="modes">
            {modes.map(({ title: s, description, Icon }) => (
              <button
                key={s}
                aria-label={s}
                aria-pressed={mode === s}
                onClick={() => {
                  select(s);
                  notify("");
                  copy("");
                  if (s === "Daily") {
                    filter([]);
                    restrict(false);
                    start(daily[0]);
                    end(daily.at(-1)!);
                  } else if (s !== "Custom") roll(s);
                }}
              >
                <Icon />
                <span>
                  {s}
                  <small>{description}</small>
                </span>
              </button>
            ))}
          </div>
          <section className="raceCard">
            <small>
              {mode === "Daily"
                ? "DAILY CHALLENGE · " + new Date().toISOString().slice(0, 10)
                : mode.toUpperCase()}
            </small>
            {mode !== "Custom" ? (
              <>
                <div className="matchup">
                  <div>
                    <small>START</small>
                    <h2>{name(a)}</h2>
                  </div>
                  <ArrowRight />
                  <div>
                    <small>
                      <Flag /> TARGET
                    </small>
                    <h2>{name(b)}</h2>
                  </div>
                </div>
              </>
            ) : (
              <div className="grid2">
                <Picker label="Start" i={a} choose={start} />
                <Picker label="Target" i={b} choose={end} />
              </div>
            )}
            <Course hops={optimal.length - 1} />
            {mode !== "Daily" && (
              <details>
                <summary>Discipline filters · {cats.length || "All"}</summary>
                {data.categories.map((c, i) => (
                  <label key={i} className="check">
                    <input
                      type="checkbox"
                      checked={cats.includes(i)}
                      onChange={() =>
                        filter(
                          cats.includes(i)
                            ? cats.filter((x) => x !== i)
                            : [...cats, i],
                        )
                      }
                    />
                    {c}
                  </label>
                ))}
                <label className="check">
                  <input
                    type="checkbox"
                    checked={lock}
                    onChange={() => restrict(!lock)}
                  />
                  Limit intermediate steps too
                </label>
              </details>
            )}
            <p className="par">
              {optimal.length > 1
                ? "Par " + (optimal.length - 1) + " hops"
                : "Choose two connected entries"}{" "}
              {blind
                ? " · Reveal a hidden title for 3s. The goal stays visible."
                : ""}{" "}
              {p.bests[key] ? " · Best " + p.bests[key] + " pts" : ""}
            </p>
            {params.has("c") &&
              pair[0] === data.nodes[a].id &&
              pair[1] === data.nodes[b].id && (
                <p>
                  Beat {params.get("c")} hops in {params.get("t")}s
                </p>
              )}
            <div className="actions">
              <Button
                variant="default"
                onClick={play}
                disabled={optimal.length < 2}
              >
                <Play />
                Start race
              </Button>
              {mode !== "Daily" && (
                <Button onClick={() => roll()}>
                  <Shuffle />
                  Shuffle
                </Button>
              )}
              {shareButton}
            </div>
            {signal}
          </section>
        </div>
        <div className="otherRace">
          <Button onClick={() => arcade(true)}>
            <Zap />
            Lightning · 60-second citation quiz
          </Button>
          <details>
            <summary>How scoring works</summary>
            <p>
              Start at 1,000 points. Each second costs 2 points and each hop
              over par costs 90. Retracing a step also counts as a hop. A hint
              reveals the next best move and adds 15 seconds to your time.
            </p>
          </details>
        </div>
      </main>
    );
  if (finish)
    return (
      <main className="raceResult">
        <section className="raceCard">
          {won && (
            <div className="medals" aria-label={stars + " stars"}>
              {[1, 2, 3].map((i) => (
                <Star key={i} fill={i <= stars ? "currentColor" : "none"} />
              ))}
            </div>
          )}
          <h1>
            {won
              ? moves === optimal.length - 1
                ? "Perfect route!"
                : "You made it!"
              : "Route revealed"}
          </h1>
          {won && (
            <h2>
              {score} points {score > (best ?? 0) ? "· Personal best" : ""}
            </h2>
          )}
          <p>
            {moves} hops · {seconds}s · {penalty}s in penalties
          </p>
          <div className="actions">
            <Button variant="default" onClick={play}>
              Retry
            </Button>
            <Button onClick={reset}>New race</Button>
            {shareButton}
          </div>
        </section>
        <h3>Your route</h3>
        <p>{trail.map(name).join(" → ")}</p>
        <h3>Shortest route</h3>
        <div className="actions">
          {optimal.map((i) => (
            <Button key={i} onClick={() => visit(i)}>
              {name(i)}
            </Button>
          ))}
        </div>
      </main>
    );
  const options: number[] = [...g.adj[current]].filter(
    (i) => i === a || i === b || !lock || allowed(i),
  );
  options.sort(
    (u, v) =>
      Number(v === hint) - Number(u === hint) ||
      Number(v === b) - Number(u === b) ||
      Number(trail.includes(u)) - Number(trail.includes(v)) ||
      name(u).localeCompare(name(v)),
  );
  const hidden = (i: number) =>
    blind &&
    i !== current &&
    i !== b &&
    i !== hint &&
    !revealed.includes(i) &&
    !trail.includes(i);
  const label = (i: number) =>
    hidden(i) ? data.nodes[i].topic + " ?" : name(i);
  function choose(i: number) {
    if (!options.includes(i)) return;
    if (hidden(i)) {
      reveal([...revealed, i]);
      add(penalty + 3);
      inspect(i);
    } else step(i);
  }
  const goal = options.includes(b);
  const filtered = options.filter((i) =>
    label(i).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="raceBoard">
      <div className="raceHead">
        <div className="raceEndpoints">
          <div>
            <small>NOW</small>
            <strong>{name(current)}</strong>
          </div>
          <ArrowRight />
          <div>
            <small>
              <Flag /> TARGET
            </small>
            <strong>{name(b)}</strong>
          </div>
        </div>
        <div className="raceStats">
          <span>
            <Timer />
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </span>
          <span>
            {moves} hops · par {optimal.length - 1}
          </span>
          <button onClick={() => stop(Date.now())}>Give up</button>
        </div>
      </div>
      <div className="raceTrack">
        <div className="raceTrail" aria-label="Your route">
          {trail.slice(-5).map((i, k) => (
            <span key={k} title={name(i)}>
              <span className="stepName">{name(i)}</span>
            </span>
          ))}
        </div>
        <strong aria-live="polite">
          {goal
            ? "Target in reach!"
            : [
                signal,
                next.length > 1 ? next.length - 1 + " hops away" : "No route",
              ]
                .filter(Boolean)
                .join(" · ")}
        </strong>
      </div>
      <div className="distanceMeter" aria-hidden="true">
        {Array.from(
          { length: Math.max(optimal.length, next.length) - 1 },
          (_, k) => (
            <span
              key={k}
              className={k < optimal.length - next.length ? "earned" : ""}
            />
          ),
        )}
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
            label={label}
            choose={choose}
            trail={trail}
          />
          <div className="raceTools">
            <Button
              disabled={!history.length}
              onClick={() => step(history.at(-1)!, true)}
            >
              <Undo2 />
              Back
            </Button>
            <Button
              disabled={hint !== -1 || goal}
              onClick={() => {
                search("");
                help(next[1]);
                add(penalty + 15);
              }}
            >
              <Lightbulb />
              Hint +15s
            </Button>
          </div>
        </div>
        <div className="raceList">
          <div className="line">
            <b>{options.length} connections</b>
            <small>{blind ? "Reveal +3s" : "Choose a hop"}</small>
          </div>
          <label className="field">
            <Search />
            <input
              aria-label="Filter connections"
              placeholder="Filter connections"
              value={query}
              onKeyDown={(e) => {
                if (e.key === "Enter" && filtered.length === 1)
                  choose(filtered[0]);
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
                onClick={() => choose(i)}
              >
                <span>
                  {label(i)}
                  {trail.includes(i) && " ↺"}
                  <small>
                    {i === b
                      ? "Finish here"
                      : i === hint
                        ? "Suggested hop"
                        : hidden(i)
                          ? "Reveal +3s"
                          : data.nodes[i].topic}
                  </small>
                </span>
                {i === b ? <Flag /> : <ArrowRight />}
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
