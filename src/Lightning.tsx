import { useEffect, useState } from "react";
import { Zap } from "lucide-react";
import { all, data, g, save, useStore } from "./store";
import { lightningRound } from "./graph.mjs";
import { Button } from "./ui";
export default function Lightning({ leave }: { leave: () => void }) {
  const best = useStore((s) => s.p.bests.lightning || 0);
  const [pool] = useState(() => {
    const popular = all.filter((i) => data.nodes[i].incoming >= 10);
    const group = new Set(popular);
    return popular.filter((i) => [...g.adj[i]].some((j) => group.has(j)));
  });
  const round = () => lightningRound(g, pool);
  const [question, next] = useState(round);
  const [until, start] = useState(0),
    [left, tick] = useState(60),
    [points, score] = useState(0),
    [combo, streak] = useState(0),
    [last, feedback] = useState("");
  useEffect(() => {
    if (!until) return;
    const id = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      tick(remaining);
      if (!remaining) {
        clearInterval(id);
        const p = useStore.getState().p;
        save({
          bests: {
            ...p.bests,
            lightning: Math.max(p.bests.lightning || 0, points),
          },
        });
      }
    }, 200);
    return () => clearInterval(id);
  }, [until, points]);
  function answer(i: number) {
    if (Date.now() >= until) return;
    const correct = i === question.answer;
    const gain = correct ? 100 + 25 * Math.min(combo, 8) : 0;
    feedback(
      correct
        ? "Correct! +" + gain
        : "It was " + data.nodes[question.answer].name,
    );
    streak(correct ? combo + 1 : 0);
    score(points + gain);
    next(round());
  }
  function play() {
    start(Date.now() + 60000);
    tick(60);
    streak(0);
    score(0);
    feedback("");
    next(round());
  }
  return (
    <main>
      <div className="line">
        <span className="eyebrow">
          <Zap /> Lightning
        </span>
        <button onClick={leave}>Exit</button>
      </div>
      {!until || !left ? (
        <section className="feature">
          <h2>
            {until
              ? "Time’s up! " + points + " points"
              : "How many links can you spot in a minute?"}
          </h2>
          <p>
            Pick the only entry directly connected by a citation in either
            direction. Each correct answer earns 100 points. Chain answers to
            build a bonus of up to 200 more per question.
          </p>
          <Button variant="default" onClick={play}>
            {until ? "Play again" : "Start 60 seconds"}
          </Button>
          <p>Personal best · {best}</p>
        </section>
      ) : (
        <section className="feature">
          <progress className="w-full" value={left} max="60" />
          <div className="line">
            <strong>{left}s</strong>
            <span>
              {combo} in a row · {points} pts
            </span>
          </div>
          <p>Which entry connects directly to</p>
          <h2>{data.nodes[question.source].name}?</h2>
          {question.choices.map((i: number) => (
            <Button
              className="w-full mb-3 min-h-14"
              key={i}
              onClick={() => answer(i)}
            >
              {data.nodes[i].name}
            </Button>
          ))}
          <div aria-live="polite">{last}</div>
        </section>
      )}
    </main>
  );
}
