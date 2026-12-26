import { useEffect, useEffectEvent, useRef, useState } from "react";
import { layouts } from "../scripts/projection.json";
import { scoreBridge } from "./bridge-score.mjs";
import BridgeMap from "./BridgeMap";
import { data, day, useStore, visit } from "./store";
import { Button } from "./ui";
import mapBank from "./map-rounds.json";
import "./middle-ground.css";

type Choice = [article: number, score: number, left: number, right: number];
type Round = [left: number, right: number, choices: Choice[]];
const mapSets = mapBank as [Round, string][];

const count = 5;
const epoch = Date.UTC(2026, 11, 26) / 86400000;

const title = (i: number) => data.nodes[i].name;

const letters = "ABCD";

function restore(
  date: number,
  storageKey: string,
): { answers: number[]; round: number } {
  try {
    const progress = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (
      progress?.date === date &&
      Array.isArray(progress.answers) &&
      progress.answers.length <= count &&
      Number.isInteger(progress.round) &&
      progress.round >= 0 &&
      progress.round < count &&
      (progress.round === progress.answers.length ||
        progress.round === progress.answers.length - 1) &&
      progress.answers.every(
        (x: number) => Number.isInteger(x) && x >= -1 && x < 4,
      )
    )
      return progress;
  } catch {
    /* Play without persistent storage. */
  }
  return { answers: [], round: 0 };
}

const duration = 30_000;
const storageKey = "sep:middle-ground:map:2";
const timerKey = "sep:middle-ground:timed";
const total = mapSets.length / count;

function QuestionTimer({
  paused,
  onExpire,
  clockKey,
}: {
  paused: boolean;
  onExpire: () => void;
  clockKey: string;
}) {
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem(timerKey) !== "off";
    } catch {
      return true;
    }
  });
  const [seconds, setSeconds] = useState(() => {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(storageKey + ":clock") || "null",
      );
      if (saved?.key === clockKey && saved.ms >= 0 && saved.ms <= duration)
        return Math.ceil(saved.ms / 1000);
    } catch {
      /* Storage is optional. */
    }
    return duration / 1000;
  });
  const remaining = useRef(seconds * 1000);
  const expire = useEffectEvent(onExpire);
  useEffect(() => {
    if (!enabled || paused) return;
    let deadline: number | null = null;
    let tickId: number;
    function tick() {
      if (deadline === null) return;
      const ms = Math.max(0, deadline - performance.now());
      setSeconds(Math.ceil(ms / 1000));
      if (ms === 0) {
        expire();
        return;
      }
      tickId = window.setTimeout(tick, ms % 1000 || 1000);
    }
    function stop() {
      clearTimeout(tickId);
      if (deadline === null) return;
      remaining.current = Math.max(0, deadline - performance.now());
      deadline = null;
      try {
        sessionStorage.setItem(
          storageKey + ":clock",
          JSON.stringify({ key: clockKey, ms: remaining.current }),
        );
      } catch {
        /* Storage is optional. */
      }
    }
    function resume() {
      if (document.hidden) return stop();
      if (deadline !== null) return;
      deadline = performance.now() + remaining.current;
      tick();
    }
    resume();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pagehide", stop);
    window.addEventListener("pageshow", resume);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("pageshow", resume);
    };
  }, [enabled, paused, clockKey]);
  return (
    <button
      className="mgTimer"
      aria-label="30-second timer"
      aria-pressed={enabled}
      title={enabled ? "Turn off timer" : "Turn on timer"}
      onClick={() => {
        setEnabled(!enabled);
        try {
          localStorage.setItem(timerKey, enabled ? "off" : "on");
        } catch {
          /* Storage is optional. */
        }
      }}
    >
      {enabled ? (
        <span role="timer">0:{String(seconds).padStart(2, "0")}</span>
      ) : (
        "Untimed"
      )}
    </button>
  );
}

export default function MiddleGround({
  paused,
  back,
}: {
  paused: boolean;
  back: () => void;
}) {
  const [date] = useState(day);
  const first = (((date - epoch) % total) + total) % total;
  const [replay, setReplay] = useState(false);
  const [{ answers, round }, update] = useState(() =>
    restore(date, storageKey),
  );
  const [summary, showSummary] = useState(answers.length === count);
  const [copied, setCopied] = useState(false);
  const question = useRef<HTMLHeadingElement>(null);
  const activeReader = useStore((s) => s.selected !== null);
  const daily = !replay;
  const dateLabel = new Date(date * 86400000).toISOString().slice(0, 10);
  const start = first * count;
  const [puzzle, explanation] = mapSets[start + round];
  const [a, b, options] = puzzle;
  const results = scoreBridge(puzzle, layouts.UMAP);
  const answer = answers[round];
  const revealed = answer !== undefined;
  const timedOut = answer === -1;
  const selected = options[answer];
  const credit = results[answer]?.points ?? 0;
  const correct = credit === 1;
  const winner = results.find((r) => r.points === 1)!;
  const complete = revealed && round === count - 1;
  const hits = answers.map((choice, i) =>
    choice === -1
      ? 0
      : scoreBridge(mapSets[start + i][0], layouts.UMAP)[choice].points,
  );
  const points = hits.reduce((sum, p) => sum + p, 0);

  function save(nextRound: number, nextAnswers: number[]) {
    const progress = { round: nextRound, answers: nextAnswers };
    update(progress);
    if (!daily) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ date, ...progress }));
    } catch {
      /* Optional. */
    }
  }
  function choose(i: number) {
    if (revealed) return;
    save(round, [...answers, i]);
    requestAnimationFrame(() =>
      question.current?.parentElement
        ?.querySelector(".mgPrompt")
        ?.scrollIntoView({ block: "start" }),
    );
  }
  useEffect(() => {
    if (revealed || activeReader || paused) return;
    function key(e: KeyboardEvent) {
      if (
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.key.length !== 1 ||
        document.querySelector('[role="dialog"]') ||
        (e.target instanceof HTMLElement &&
          e.target.matches("input, textarea, [contenteditable]"))
      )
        return;
      const i = letters.indexOf(e.key.toUpperCase());
      if (i !== -1) choose(i);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [revealed, activeReader, paused, answers, round]);

  function next() {
    if (complete) {
      question.current?.closest(".surface")?.scrollTo(0, 0);
      showSummary(true);
      return;
    }
    save(round + 1, answers);
    question.current?.focus({ preventScroll: true });
    question.current?.closest(".surface")?.scrollTo(0, 0);
  }
  async function share() {
    const text = [
      "Middle Ground · 3D · " + dateLabel,
      points +
        "/5  " +
        hits
          .map((hit) => (hit === 1 ? "■" : hit === 0.5 ? "◩" : "□"))
          .join(" "),
      location.origin + location.pathname + "#middle-ground",
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      prompt("Copy your score", text);
    }
  }
  if (summary)
    return (
      <main className="middleGround mgResults">
        <div className="mgHeading">
          <h1>Middle Ground</h1>
          <span>{daily ? dateLabel : "Replay"}</span>
        </div>
        <h2
          tabIndex={-1}
          ref={(node) => {
            node?.focus({ preventScroll: true });
          }}
        >
          Final score{" "}
          <strong>
            {points} / {count}
          </strong>
        </h2>
        <ol>
          {hits.map((hit, i) => {
            const [r] = mapSets[start + i];
            const best = scoreBridge(r, layouts.UMAP).find(
              (item) => item.points === 1,
            )!;
            return (
              <li key={i}>
                <div>
                  <small>
                    {title(r[0])} × {title(r[1])}
                  </small>
                  <span>{title(best.id)}</span>
                </div>
                <b
                  className={
                    hit === 1 ? "mgSuccess" : hit ? "mgPartial" : "mgMiss"
                  }
                >
                  {hit === 1
                    ? "+1"
                    : hit
                      ? "+½"
                      : answers[i] === -1
                        ? "Time’s up"
                        : "0"}
                </b>
              </li>
            );
          })}
        </ol>
        <div className="mgActions">
          <Button
            variant="default"
            onClick={(event) => {
              event.currentTarget.closest(".surface")?.scrollTo(0, 0);
              setReplay(true);
              update({ answers: [], round: 0 });
              setCopied(false);
              showSummary(false);
              requestAnimationFrame(() =>
                question.current?.focus({ preventScroll: true }),
              );
            }}
          >
            Replay
          </Button>
          <Button variant="ghost" onClick={back}>
            Back to games
          </Button>
          {daily && (
            <Button variant="ghost" onClick={share}>
              {copied ? "Copied" : "Share score"}
            </Button>
          )}
        </div>
      </main>
    );
  return (
    <main className="middleGround">
      <div className="mgHeading">
        <h1>Middle Ground</h1>
        <span>{daily ? dateLabel : "Replay"}</span>
      </div>
      <div className="mgStatus">
        <span>
          Round {round + 1} of {count}
        </span>
        {!revealed && (
          <QuestionTimer
            key={start + round}
            clockKey={
              (daily ? "daily:" : "replay:") + date + ":" + (start + round)
            }
            paused={paused || activeReader}
            onExpire={() => choose(-1)}
          />
        )}
        <span>
          {points} {points === 1 ? "point" : "points"}
        </span>
      </div>
      <h2 ref={question} tabIndex={-1}>
        <span>{title(a)}</span>
        <em aria-hidden="true">?</em>
        <span>{title(b)}</span>
      </h2>
      <div role="status" aria-atomic="true" className="mgPrompt">
        {revealed ? (
          <>
            <strong
              className={
                correct ? "mgSuccess" : credit ? "mgPartial" : "mgMiss"
              }
            >
              {timedOut
                ? "Time’s up."
                : correct
                  ? "Correct! +1"
                  : credit
                    ? "Close! +½"
                    : "Not quite."}
            </strong>
            <span>{title(winner.id)} is nearest to the centre in 3D.</span>
          </>
        ) : (
          "Which article sits closest to the midpoint on the 3D map?"
        )}
      </div>
      {revealed && (
        <BridgeMap
          key={start + round}
          left={a}
          right={b}
          winner={winner.id}
          pick={selected?.[0]}
          coords={layouts.UMAP}
        />
      )}
      <div className="mgChoices">
        {options.map((choice, i) => {
          const { id, score, points: award } = results[i];
          const right = award === 1;
          const content = (
            <>
              <b>{letters[i]}</b>
              <span>{title(id)}</span>
            </>
          );
          return revealed ? (
            <div
              key={id}
              className={
                right
                  ? choice === selected
                    ? "mgRight mgHit"
                    : "mgRight"
                  : choice === selected
                    ? credit
                      ? "mgNear"
                      : "mgWrong"
                    : ""
              }
            >
              {content}
              <small>
                {(right || choice === selected) && (
                  <span>
                    {right
                      ? choice === selected
                        ? "Correct"
                        : "Closest"
                      : credit
                        ? "Your pick +½"
                        : "Your pick"}
                  </span>
                )}
                {(score * 100).toFixed(1)}%
              </small>
            </div>
          ) : (
            <button key={id} onClick={() => choose(i)}>
              {content}
            </button>
          );
        })}
      </div>
      {revealed ? (
        <div className="mgReveal">
          <div>
            <p>
              {complete && (
                <strong>
                  Final score · {points} / {count}
                </strong>
              )}
              {explanation}{" "}
              {selected && !correct && (
                <>
                  Your pick was {(results[answer].score * 100).toFixed(1)}% from
                  the centre.{" "}
                </>
              )}
              {title(winner.id)} was {(winner.score * 100).toFixed(1)}% away.
              Each clue is 100% away.
            </p>
          </div>
          <div className="mgActions">
            <Button variant="default" onClick={next}>
              {complete ? "See results" : "Next pair"}
            </Button>
            <Button variant="ghost" onClick={() => visit(winner.id)}>
              Read article
            </Button>
          </div>
        </div>
      ) : (
        <small className="mgHint">
          Choose an answer or press A, B, C or D. Tap the timer to switch it on
          or off.
        </small>
      )}
      <details>
        <summary>How do the distances work?</summary>
        <p>
          The circle marks the halfway point. We measure straight-line distance
          in three dimensions. The centre is 0% and each clue is 100%. Rotating
          the view changes what you see, but the distances stay the same.
        </p>
        <p>
          We check all {(data.nodes.length - 2).toLocaleString("en-US")} other
          articles and keep a puzzle only when the closest one also relates to
          both clues in the full text embeddings. Nearest earns one point.
          Within 25 percentage points of it earns half.
        </p>
        {revealed && (
          <table>
            <caption>
              Distance from the centre and similarity to each clue
            </caption>
            <thead>
              <tr>
                <th>Article</th>
                <th>Distance</th>
                <th>{title(a)}</th>
                <th>{title(b)}</th>
              </tr>
            </thead>
            <tbody>
              {options.map(([id, , l, r], i) => (
                <tr key={id}>
                  <th scope="row">{title(id)}</th>
                  <td>{(results[i].score * 100).toFixed(1)}%</td>
                  <td>{l.toFixed(3)}</td>
                  <td>{r.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </details>
    </main>
  );
}
