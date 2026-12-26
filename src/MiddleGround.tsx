import { useEffect, useRef, useState } from "react";
import { layouts } from "../scripts/projection.json";
import { scoreBridge } from "./bridge-score.mjs";
import BridgeMap from "./BridgeMap";
import { data, g, day, useStore, visit } from "./store";
import { Button } from "./ui";
import bank from "./middle-ground.json";
import "./middle-ground.css";

type Choice = [article: number, score: number, left: number, right: number];
type Round = [left: number, right: number, choices: Choice[]];
const sets = bank as Round[];
const count = 5;
const total = sets.length / count;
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
        (x: number) => Number.isInteger(x) && x >= 0 && x < 4,
      )
    )
      return progress;
  } catch {
    /* Play without persistent storage. */
  }
  return { answers: [], round: 0 };
}

type Result = ReturnType<typeof scoreBridge>[number];
function explanation(results: Result[], answer: number) {
  const pick = results[answer];
  const sorted = [...results].sort((a, b) => b.score - a.score);
  const best = pick.points === 1 ? pick : sorted[0];
  const other = pick === best ? sorted.find((r) => r !== best)! : pick;
  const lead = (best.score - other.score).toFixed(3);
  if (best.score === other.score)
    return `${title(best.id)} and ${title(other.id)} tied after rounding. Both earn a full point.`;
  const factors = [
    { name: "meaning", gain: 0.7 * (best.meaning - other.meaning) },
    { name: "map proximity", gain: 0.2 * (best.map - other.map) },
    { name: "citation links", gain: 0.05 * (best.links - other.links) },
  ].sort((a, b) => b.gain - a.gain);
  const gap =
    pick === best
      ? `You beat ${title(other.id)} by ${lead}.`
      : `Your pick was ${lead} behind.`;
  return (
    gap +
    " " +
    title(best.id) +
    " gained the most from " +
    factors[0].name +
    "." +
    (pick.points === 0.5 ? " Within 0.050 earns half a point." : "")
  );
}

export default function MiddleGround({
  blended,
  switchMode,
}: {
  blended: boolean;
  switchMode: () => void;
}) {
  const storageKey = blended
    ? "sep:middle-ground:blend:1"
    : "sep:middle-ground:1";
  const [date] = useState(day);
  const first = (((date - epoch) % total) + total) % total;
  const [setIndex, selectSet] = useState(first);
  const [{ answers, round }, update] = useState(() =>
    restore(date, storageKey),
  );
  const [copied, setCopied] = useState(false);
  const question = useRef<HTMLHeadingElement>(null);
  const activeReader = useStore((s) => s.selected !== null);
  const daily = setIndex === first;
  const dateLabel = new Date(date * 86400000).toISOString().slice(0, 10);
  const start = setIndex * count;
  const puzzle = sets[start + round];
  const [a, b, options] = puzzle;
  function scores(r: Round) {
    if (blended) return scoreBridge(r, layouts.UMAP, g.adj);
    const best = Math.max(...r[2].map((c) => c[1]));
    return r[2].map(([id, score]) => ({
      id,
      score,
      meaning: score,
      points: score === best ? 1 : 0,
      map: 0,
      links: 0,
    }));
  }
  const results = scores(puzzle);
  const answer = answers[round];
  const selected = options[answer];
  const credit = results[answer]?.points;
  const correct = credit === 1;
  const closest = correct
    ? selected
    : options[results.findIndex((r) => r.points === 1)];
  const complete = !!selected && round === count - 1;
  const hits = answers.map(
    (choice, i) => scores(sets[start + i])[choice].points,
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
    if (selected) return;
    save(round, [...answers, i]);
    requestAnimationFrame(() =>
      question.current?.parentElement
        ?.querySelector(blended ? ".mgPrompt" : ".mgActions")
        ?.scrollIntoView({ block: blended ? "start" : "nearest" }),
    );
  }
  useEffect(() => {
    if (selected || activeReader) return;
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
  }, [selected, activeReader, answers, round]);

  function next() {
    if (complete) {
      let index = (setIndex + total - 1) % total;
      if (index === first) index = (index + total - 1) % total;
      selectSet(index);
      update({ answers: [], round: 0 });
      setCopied(false);
    } else save(round + 1, answers);
    question.current?.focus({ preventScroll: true });
    question.current?.closest(".surface")?.scrollTo(0, 0);
  }
  async function share() {
    const text = [
      (blended ? "Middle Ground · Blend · " : "Middle Ground · ") + dateLabel,
      points +
        "/5  " +
        hits
          .map((hit) => (hit === 1 ? "■" : hit === 0.5 ? "◩" : "□"))
          .join(" "),
      location.origin +
        location.pathname +
        (blended ? "#middle-ground-blend" : "#middle-ground"),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      prompt("Copy your score", text);
    }
  }
  return (
    <main className="middleGround">
      <div className="mgHeading">
        <h1>Middle Ground</h1>
        <span>{daily ? dateLabel : "Practice"}</span>
      </div>
      <div className="mgModes" role="group" aria-label="Scoring">
        <button aria-pressed={!blended} onClick={() => blended && switchMode()}>
          Meaning
        </button>
        <button aria-pressed={blended} onClick={() => !blended && switchMode()}>
          Blend · 3D
        </button>
      </div>
      <div className="mgStatus">
        <span>
          Round {round + 1} of {count}
        </span>
        <span>
          {points} {blended ? (points === 1 ? "point" : "points") : "correct"}
        </span>
      </div>
      <h2 ref={question} tabIndex={-1}>
        <span>{title(a)}</span>
        <em aria-hidden="true">?</em>
        <span>{title(b)}</span>
      </h2>
      <div role="status" aria-atomic="true" className="mgPrompt">
        {selected ? (
          <>
            <strong
              className={
                correct ? "mgSuccess" : credit ? "mgPartial" : "mgMiss"
              }
            >
              {correct ? "Correct! +1" : credit ? "Close! +½" : "Not quite."}
            </strong>
            <span>
              {title(closest[0])}{" "}
              {blended
                ? results.filter((r) => r.points === 1).length > 1
                  ? "ties for the highest score."
                  : "has the highest combined score."
                : "is closest to the midpoint."}
            </span>
          </>
        ) : blended ? (
          <>
            Which article connects these two best?
            <span className="mgRule">
              70% meaning · 20% map proximity · 10% citations
            </span>
          </>
        ) : (
          "Which article is closest in meaning to the midpoint between these two?"
        )}
      </div>
      {selected && blended && (
        <BridgeMap
          key={start + round}
          left={a}
          right={b}
          winner={closest[0]}
          pick={selected[0]}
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
          return selected ? (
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
                        : blended
                          ? "Best"
                          : "Closest"
                      : credit
                        ? "Your pick +½"
                        : "Your pick"}
                  </span>
                )}
                {score.toFixed(3)}
              </small>
            </div>
          ) : (
            <button key={id} onClick={() => choose(i)}>
              {content}
            </button>
          );
        })}
      </div>
      {selected ? (
        <div className="mgReveal">
          <div>
            <p>
              {blended ? (
                explanation(results, answer)
              ) : correct ? (
                <>
                  Your pick scored {closest[1].toFixed(3)} against the midpoint,
                  the highest of all{" "}
                  {(data.nodes.length - 2).toLocaleString("en-US")} candidates.
                </>
              ) : selected[2] > closest[2] || selected[3] > closest[3] ? (
                <>
                  Your pick was closer to{" "}
                  {title(selected[2] > closest[2] ? a : b)}, but{" "}
                  {title(closest[0])} had a bigger lead on{" "}
                  {title(selected[2] > closest[2] ? b : a)}.
                </>
              ) : (
                <>
                  {title(closest[0])} matched {title(a)} and {title(b)} at least
                  as closely as your pick, winning by{" "}
                  {(closest[1] - selected[1]).toFixed(3)} overall.
                </>
              )}
            </p>
            {complete && (
              <strong>
                Final score · {points} / {count}
              </strong>
            )}
          </div>
          <div className="mgActions">
            <Button variant="default" onClick={next}>
              {complete ? "Play five more" : "Next pair"}
            </Button>
            {complete && daily && (
              <Button variant="ghost" onClick={share}>
                {copied ? "Copied" : "Share score"}
              </Button>
            )}
            <Button variant="ghost" onClick={() => visit(closest[0])}>
              Read article
            </Button>
          </div>
        </div>
      ) : (
        <small className="mgHint">
          Choose an answer or press A, B, C or D.
        </small>
      )}
      <details>
        <summary>
          {blended
            ? "How is the blend scored?"
            : "How is the midpoint calculated?"}
        </summary>
        {blended && (
          <>
            {selected && (
              <table>
                <caption>Scores for the four choices</caption>
                <thead>
                  <tr>
                    <th>Article</th>
                    <th>Meaning</th>
                    <th>Map</th>
                    <th>Links</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r) => (
                    <tr key={r.id}>
                      <th scope="row">{title(r.id)}</th>
                      <td>{r.meaning.toFixed(3)}</td>
                      <td>{r.map.toFixed(3)}</td>
                      <td>{r.links}/2</td>
                      <td>{r.score.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p>
              Meaning uses the original 3,072-dimensional midpoint score. Map
              proximity uses the distance to the midpoint in the Atlas UMAP
              layout. We divide half the distance between clues by that same
              length plus the distance from the answer to the centre. The centre
              scores 1 and either clue scores 0.5. Each clue connected by a
              citation in either direction adds 0.05 to the total.
            </p>
            <p>
              The best of the four choices earns one point. Scores are rounded
              to three decimals. Ties earn full credit and answers within 0.050
              of the top score earn half a point. Blend and Meaning save
              separate scores.
            </p>
          </>
        )}

        {!blended && selected && (
          <table>
            <caption>Similarity to each clue and to their midpoint</caption>
            <thead>
              <tr>
                <th>Article</th>
                <th>{title(a)}</th>
                <th>{title(b)}</th>
                <th>Midpoint</th>
              </tr>
            </thead>
            <tbody>
              {options.map(([id, score, left, right]) => (
                <tr key={id}>
                  <th scope="row">{title(id)}</th>
                  <td>{left.toFixed(3)}</td>
                  <td>{right.toFixed(3)}</td>
                  <td>{score.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!blended && (
          <>
            <p>
              We take the two articles’ full-text embeddings, scale each to unit
              length and average them. We then compare every other article to
              that midpoint using cosine similarity across all 3,072 dimensions.
              The highest score wins.
            </p>
            <p>
              For a given pair, this produces the same ranking as averaging the
              two clue similarities. A strong match to one clue can offset a
              weaker match to the other. The scores reflect the model’s reading
              of the articles.
            </p>
          </>
        )}
      </details>
    </main>
  );
}
