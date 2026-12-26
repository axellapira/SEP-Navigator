import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Search,
  Moon,
  Sun,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import DepthImage from "./react-bits/depth-image";
import { LifeStudy, LifeButton } from "./Life";
import { pages, icons } from "./navigation";

import Swap from "./react-bits/3d-letter-swap";
import StaggeredText from "./react-bits/staggered-text";
import Magnet from "./react-bits/Magnet";
import { data, g, set, save, useStore } from "./store";

import "./landing.css";
import CardSpread from "./react-bits/card-spread";
import { books } from "./covers";

// Reuse the Atlas projection, without loading a second graph engine.
function IdeaPrint() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const controller = new AbortController();
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        fetch("./ideas-3d.json", { signal: controller.signal })
          .then((r) => r.json())
          .then((rows: number[][]) => {
            const c = el.getContext("2d");
            if (!c) return;
            c.fillStyle = "#ff8585";
            for (const [x, y] of rows)
              c.fillRect(
                Math.round(x * 0.114) + 20,
                Math.round(y * 0.063) + 20,
                6,
                6,
              );
            c.fillStyle = "#ffdfc5";
            for (const [slug] of questions) {
              const [x, y] = rows[g.ids.get("/entries/" + slug + "/")];
              c.fillRect(
                Math.round(x * 0.114) + 14,
                Math.round(y * 0.063) + 14,
                18,
                18,
              );
            }
          })
          .catch(() => {
            if (!controller.signal.aborted) el.hidden = true;
          });
      },
      { rootMargin: "300px" },
    );
    observer.observe(el);
    return () => {
      controller.abort();
      observer.disconnect();
    };
  }, []);
  return (
    <canvas
      width="1200"
      height="680"
      className="ideaPrint"
      aria-hidden="true"
      ref={canvas}
    />
  );
}
function FlagPrint() {
  const corner = (x: number, y: number) => [
    x * 28,
    y * 25 + 36 * Math.sin(x * 0.39 + y * 0.13) + 1.2 * x,
  ];
  return (
    <svg
      className="flagPrint"
      viewBox="0 0 616 290"
      aria-hidden="true"
      fill="currentColor"
    >
      {Array.from({ length: 220 }, (_, i) => {
        const x = i % 22,
          y = Math.floor(i / 22);
        if ((x + y) % 2) return null;
        return (
          <polygon
            key={i}
            points={[
              corner(x, y),
              corner(x + 1, y),
              corner(x + 1, y + 1),
              corner(x, y + 1),
            ].join(" ")}
          />
        );
      })}
    </svg>
  );
}
const questions = [
  [
    "time",
    "Does time really pass?",
    "A train travels at sixty miles an hour. If time moves too, what would you measure its speed against?",
  ],
  [
    "love",
    "Can we choose whom we love?",
    "You can decide to stay with someone. Could you decide, just as deliberately, to fall in love with them?",
  ],
  [
    "turing-test",
    "Can a machine think?",
    "Two strangers answer your questions in writing. One is a machine. If you can’t tell which, what have you learnt about thinking?",
  ],
  [
    "identity-personal",
    "Which one is you?",
    "A teleporter makes a perfect copy of you on Mars. Then the machine fails to destroy the original. Who gets to go home?",
  ],
  [
    "justice",
    "Who gets the flute?",
    "One child made it, another plays it beautifully, and a third has no toys at all. Each thinks the flute is theirs.",
  ],
  [
    "beauty",
    "Can taste be wrong?",
    "You find a painting beautiful. I find it dull. When you ask me to look again, what do you hope I’ll see?",
  ],
  [
    "freewill",
    "Could I have done otherwise?",
    "Rewind the world to the instant before you made a choice. Leave every detail exactly as it was. Could you choose differently?",
  ],
  [
    "democracy",
    "Why should I obey the majority?",
    "A vote goes against you by a single ballot. What gives the winning side the right to decide for you?",
  ],
  [
    "death",
    "Can death be bad for us?",
    "We seldom resent the centuries we missed before we were born. Why do we feel so differently about the ones we’ll miss after we die?",
  ],
  [
    "friendship",
    "What do friends owe each other?",
    "Your closest friend asks you to lie on their behalf. Does friendship give you a reason to say yes?",
  ],
  [
    "privacy",
    "Who owns a secret?",
    "You tell a friend something in confidence. Years later they put it in a memoir. Whose story was it to tell?",
  ],
  [
    "life-meaning",
    "Is a happy life enough?",
    "Imagine a life spent doing something you adore, convinced it matters. Would it make a difference if you were mistaken?",
  ],
] as const;

function QuestionIndex({ open }: { open: () => void }) {
  const [first, change] = useState<number>(
    () => history.state?.questionOffset ?? 0,
  );
  const [slug, question, puzzle] = questions[first];
  const local = g.ids.get("/entries/" + slug + "/");
  const entry = data.nodes[local];
  function turn(step: number) {
    const questionOffset = (first + step + questions.length) % questions.length;
    change(questionOffset);
    history.replaceState({ ...history.state, questionOffset }, "");
  }
  const theme = useStore((s) => s.p.theme);
  function explore(local: number) {
    const { c: cat, topic } = data.nodes[local];
    set({ cat, topic, local, selected: null, atlasView: "citations" });
    open();
  }
  return (
    <div className="questionSpread">
      <div className="jacket">
        <div
          role="group"
          className="questionIndex"
          aria-labelledby="questionTitle"
        >
          <div className="folio">
            <span>
              {String(first + 1).padStart(2, "0")} / {questions.length}
            </span>
            <button aria-label="Previous question" onClick={() => turn(-1)}>
              <ArrowLeft />
            </button>
            <button aria-label="Next question" onClick={() => turn(1)}>
              <ArrowRight />
            </button>
          </div>
          <div className="puzzle" aria-live="polite" aria-atomic="true">
            <h2 id="questionTitle" tabIndex={-1}>
              {question}
            </h2>
            <p>{puzzle}</p>
            <div className="puzzleSource">
              <LifeButton
                className="question"
                onClick={() => explore(local)}
                aria-label={"Explore " + entry.name + " in Atlas"}
              >
                {entry.name} <ArrowUpRight aria-hidden="true" />
              </LifeButton>
              <span>by {entry.author}</span>
            </div>
          </div>
        </div>
        <CardSpread
          cards={books}
          className="editions"
          ariaLabel="Illustrated editions"
          theme={theme}
          arc={66}
          radius={420}
          cardWidth={174}
          cardHeight={251}
          cardPadding={0}
          cardRadius={2}
          lift={38}
          shadow={0.23}
          maxScale={1.4}
          onCardClick={(card) => explore(g.search(card.alt!, 1)[0])}
        />
      </div>
    </div>
  );
}

export default function Landing({
  navigate: go,
  search,
}: {
  navigate: (i: number) => void;
  search: () => void;
}) {
  const cover = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (cover.current)
      cover.current.scrollTop = history.state?.coverScroll ?? 0;
  }, []);
  function navigate(i: number, view: "meaning" | "citations" = "meaning") {
    if (i === 0 && view !== "citations")
      set({ atlasView: view, cat: -1, topic: "", local: null });
    history.replaceState(
      { ...history.state, coverScroll: cover.current?.scrollTop },
      "",
    );
    go(i);
  }
  const theme = useStore((s) => s.p.theme);
  const dark = theme === "dark";
  const staticPortrait =
    navigator.hardwareConcurrency <= 2 ||
    (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection?.saveData;

  return (
    <div className="cover" ref={cover}>
      <div className="jacket">
        <div className="mast">
          <div className="sitemap" role="navigation" aria-label="Main">
            {pages.map((s, i) => {
              const Icon = icons[i];
              return (
                <LifeButton key={s} onClick={() => navigate(i)}>
                  <Icon aria-hidden="true" />
                  <Swap
                    as="span"
                    theme={theme}
                    duration={0.32}
                    staggerInterval={0.02}
                  >
                    {s}
                  </Swap>
                </LifeButton>
              );
            })}
          </div>
          <div className="coverTools">
            <LifeButton
              className="lookup"
              aria-label="Search entries"
              onClick={search}
            >
              <Search /> <span>Search</span>
            </LifeButton>
            <LifeButton
              aria-label="Switch theme"
              title="Switch theme"
              onClick={() => save({ theme: dark ? "light" : "dark" })}
            >
              {dark ? <Sun /> : <Moon />}
            </LifeButton>
          </div>
        </div>
        <div className="frontispiece">
          <StaggeredText
            as="h1"
            text="An atlas of philosophy"
            segmentBy="lines"
            blur={false}
            delay={65}
            duration={0.38}
            from={{ opacity: 0, y: 12 }}
            to={{ opacity: 1, y: 0 }}
          />
          <div className="preface">
            <p className="dek">
              Follow the connections between{" "}
              {data.nodes.length.toLocaleString("en-US")} articles in the
              Stanford Encyclopedia of Philosophy.
            </p>
            <div className="entrypoints">
              <Magnet maxOffset={4} magnetStrength={10} padding={22}>
                <LifeButton className="enter" onClick={() => navigate(0)}>
                  <Swap
                    as="span"
                    theme="dark"
                    duration={0.28}
                    staggerInterval={0.014}
                    blur={false}
                  >
                    Open the atlas
                  </Swap>{" "}
                  <ArrowUpRight />
                </LifeButton>
              </Magnet>
              <LifeButton
                className="turnPage"
                onClick={(e) => {
                  const target = e.currentTarget
                    .closest(".cover")
                    ?.querySelector<HTMLElement>("#questionTitle");
                  target?.focus({ preventScroll: true });
                  target?.closest(".questionSpread")?.scrollIntoView({
                    behavior: matchMedia("(prefers-reduced-motion: reduce)")
                      .matches
                      ? "instant"
                      : "smooth",
                  });
                }}
              >
                Explore below <ArrowDown />
              </LifeButton>
            </div>
          </div>
          <figure className="portrait">
            <LifeStudy>
              <div className="plaster">
                {staticPortrait ? (
                  <img src="./thinker-normal.webp" alt="A philosopher" />
                ) : (
                  <DepthImage
                    image="./thinker-normal.webp"
                    depthMap="./thinker-depth.webp"
                    clay
                    detail={0}
                    alt="A philosopher. Move the pointer or use the arrow keys to change the light."
                    theme={theme}
                    autoOrbit={false}
                    displacement={0.6}
                    normalStrength={1.1}
                    depthSmoothing={0.6}
                    depthContrast={1}
                    shadowIntensity={0.85}
                    shadowSoftness={0.045}
                    lightIntensity={0.82}
                    ambient={dark ? 0.032 : 0.065}
                    bounce={0.09}
                    falloff={0}
                    elevation={0.55}
                    follow={0.14}
                    dpr={navigator.hardwareConcurrency <= 4 ? 1 : 2}
                    fallbackColor={dark ? "#090e18" : "#ffffff"}
                  />
                )}
              </div>
            </LifeStudy>
          </figure>
        </div>
      </div>
      <QuestionIndex open={() => navigate(0, "citations")} />
      <div className="jacket bookSpread">
        <div>
          <h2>Map of ideas</h2>
          <p>
            Turn the map to explore the archive in 3D. Choose three ideas to see
            which articles connect them.
          </p>
          <LifeButton
            className="pageLink"
            onClick={() => navigate(0, "meaning")}
          >
            Explore the map <ArrowUpRight />
          </LifeButton>
        </div>

        <IdeaPrint />
      </div>
      <div className="finishSpread">
        <div className="jacket">
          <div>
            <h2>Speedrun</h2>
            <p>
              Follow citations from one article to another. Find the shortest
              route and beat your best time.
            </p>
            <LifeButton className="pageLink" onClick={() => navigate(1)}>
              Choose a race <ArrowUpRight />
            </LifeButton>
          </div>
          <FlagPrint />
        </div>
      </div>
    </div>
  );
}
