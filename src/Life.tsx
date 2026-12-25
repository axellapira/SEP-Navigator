import { useId, useEffect, useRef, useState } from "react";
import { Pause, Play, Pencil, RotateCcw } from "lucide-react";
import { useStore } from "./store";

function life(width: number, height: number) {
  let cells = new Uint8Array(width * height),
    next = cells.slice();
  return {
    seed(x: number, y: number, rows: string[]) {
      rows.forEach((row, j) =>
        [...row].forEach((value, i) => {
          if (value === "1") cells[(j + y) * width + x + i] = 1;
        }),
      );
    },
    alive(x: number, y: number) {
      return cells[y * width + x] === 1;
    },
    tick() {
      for (let y = 1; y < height - 1; y++)
        for (let x = 1; x < width - 1; x++) {
          const i = x + y * width;
          const n =
            cells[i - width - 1] +
            cells[i - width] +
            cells[i - width + 1] +
            cells[i - 1] +
            cells[i + 1] +
            cells[i + width - 1] +
            cells[i + width] +
            cells[i + width + 1];
          next[i] = Number(n === 3 || (n === 2 && cells[i] === 1));
        }
      [cells, next] = [next, cells];
    },
    paint(
      c: CanvasRenderingContext2D,
      size: number,
      color?: (x: number, y: number) => string,
    ) {
      c.clearRect(0, 0, c.canvas.width, c.canvas.height);
      cells.forEach((v, i) => {
        if (v && color) c.fillStyle = color(i % width, Math.floor(i / width));
        if (v)
          c.fillRect(
            (i % width) * size,
            Math.floor(i / width) * size,
            size - 1,
            size - 1,
          );
      });
    },
  };
}
const glider = ["010", "001", "111"];
const acorn = ["0100000", "0001000", "1100111"];
const rPentomino = ["011", "110", "010"];
let pausedForSession = false;
const motionQuery = "(prefers-reduced-motion: reduce)";
// The full block breaks into small colonies inside the original hit area.
// A separate, short-lived board keeps hover feedback out of the portrait.
export function LifeButton({
  children,
  onPointerEnter,
  onPointerLeave,
  ...props
}: React.ComponentPropsWithoutRef<"button">) {
  const layer = useRef<HTMLCanvasElement>(null);
  const timer = useRef<number | undefined>(undefined);
  function stop() {
    window.clearTimeout(timer.current);
    if (layer.current) layer.current.hidden = true;
  }
  useEffect(() => () => window.clearTimeout(timer.current), []);
  function release(e: React.PointerEvent<HTMLButtonElement>) {
    onPointerLeave?.(e);
    stop();
    const canvas = layer.current;
    if (
      !canvas ||
      e.pointerType !== "mouse" ||
      matchMedia(motionQuery).matches ||
      pausedForSession
    )
      return;
    const w = e.currentTarget.clientWidth,
      h = e.currentTarget.clientHeight;
    if (!w || !h) return;
    const size = 5,
      cols = Math.ceil(w / size),
      rows = Math.ceil(h / size);
    const board = life(cols + 2, rows + 2);
    for (let y = 1; y <= rows; y++) {
      board.seed(1, y, [
        Array.from({ length: cols }, () =>
          Math.random() < 0.38 ? "1" : "0",
        ).join(""),
      ]);
    }
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const c = canvas.getContext("2d");
    if (!c) return;
    c.scale(ratio, ratio);
    c.translate(-size, -size);
    c.fillStyle = getComputedStyle(canvas).color;
    canvas.hidden = false;
    let generation = 0;
    function frame() {
      if (!canvas?.isConnected || generation === 9 || pausedForSession) {
        stop();
        return;
      }
      c!.clearRect(size, size, w, h);
      c!.globalAlpha = 0.58 * (1 - generation / 9);
      board.paint(c!, size);
      board.tick();
      generation++;
      timer.current = window.setTimeout(frame, 82);
    }
    frame();
  }
  return (
    <button
      {...props}
      data-life=""
      onPointerEnter={(e) => {
        stop();
        onPointerEnter?.(e);
      }}
      onPointerLeave={release}
    >
      {children}
      <canvas hidden ref={layer} className="buttonCells" aria-hidden="true" />
    </button>
  );
}

function colony() {
  const board = life(72, 64);
  // The disc and the portrait share the board. Oscillators straddle
  // the rim, changing between ink and cut paper as they move.
  board.seed(7, 7, glider);
  board.seed(3, 14, ["1100", "1100", "0011", "0011"]);
  board.seed(1, 23, ["111"]);
  board.seed(2, 34, rPentomino);
  board.seed(6, 42, ["1100", "1100", "0011", "0011"]);
  board.seed(12, 4, ["111"]);
  // A seam of moving colonies along the hair and robe, and sparse
  // oscillators further out so the drawing stays alive as it settles.
  for (const [x, y] of [
    [44, 9],
    [46, 21],
    [48, 36],
    [43, 48],
    [53, 50],
    [61, 7],
    [59, 30],
  ])
    board.seed(x, y, glider);
  for (const [x, y] of [
    [40, 5],
    [48, 14],
    [44, 29],
    [42, 40],
    [52, 24],
    [49, 52],
  ])
    board.seed(x, y, acorn);
  for (const [x, y] of [
    [51, 9],
    [45, 17],
    [43, 25],
    [49, 33],
    [48, 45],
    [56, 41],
    [52, 57],
  ])
    board.seed(x, y, rPentomino);
  for (const [x, y] of [
    [64, 19],
    [60, 48],
    [55, 3],
    [66, 37],
  ])
    board.seed(x, y, ["111"]);
  board.seed(59, 13, ["0110", "1001", "0110"]);
  board.seed(62, 25, ["1100", "1100", "0011", "0011"]);
  return board;
}
// The clip and the simulation share one 72 × 64 coordinate system.
// Use runs of cells to clip the relief without reading back WebGL pixels.
function silhouette(board: ReturnType<typeof life>) {
  let d = "";
  for (let y = 0; y < 64; y++) {
    // Break up the hard crop at the outer edge of the robe.
    let start =
      y >= 49 ? Math.max(0, 10 - Math.floor((y - 49) / 3) + (y % 2)) : 0;
    const seam = 42 + Math.max(0, y - 45) * 0.33;
    for (let x = start; x <= 61; x++) {
      const grain = ((x * 179 + y * 317 + x * y * 19) % 101) / 101;
      const intact =
        x < seam + grain * 10 && !(board.alive(x, y) && (x < 15 || x >= 38));
      if (intact) continue;
      if (start < x) d += "M" + start + " " + y + "H" + x + "v1H" + start + "Z";
      start = x + 1;
    }
  }
  return d;
}
export function LifeStudy({ children }: { children: React.ReactNode }) {
  const clipId = useId();
  const outline = useRef<SVGPathElement>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const palette = useRef({ accent: "", paper: "", ink: "" });
  const counter = useRef<HTMLSpanElement>(null);
  const [paused, pause] = useState(
    () => pausedForSession || matchMedia(motionQuery).matches,
  );
  const [drawing, draw] = useState(false);
  const theme = useStore((s) => s.p.theme);
  const [simulation] = useState(() => ({ board: colony(), generation: 0 }));
  function paint() {
    const el = ref.current!,
      c = el.getContext("2d")!;
    outline.current!.setAttribute("d", silhouette(simulation.board));
    const { accent, paper, ink } = palette.current;
    simulation.board.paint(c, 12, (x, y) => {
      // The disc is centred at (25, 26) in board coordinates.
      if (x < 15)
        return Math.hypot(x + 0.5 - 25, y + 0.5 - 26) <= 24 ? paper : accent;
      return (x * 7 + y * 13) % 5 < 2 ? ink : accent;
    });
    counter.current!.textContent =
      "GEN " + String(simulation.generation).padStart(4, "0");
  }
  useEffect(() => {
    const style = getComputedStyle(ref.current!);
    palette.current = {
      accent: style.getPropertyValue("--life-ink").trim(),
      paper: style.getPropertyValue("--paper").trim(),
      ink: style.getPropertyValue("--life-shadow").trim(),
    };
    paint();
    if (paused) return;
    const entry = ref
      .current!.closest(".frontispiece")
      ?.querySelector(".enter");
    function launch() {
      if (matchMedia(motionQuery).matches) return;
      simulation.board.seed(53, 18, glider);
      paint();
    }
    entry?.addEventListener("pointerenter", launch);
    entry?.addEventListener("focus", launch);
    let timer: number | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      clearInterval(timer);
      if (entry.isIntersecting)
        timer = window.setInterval(() => {
          if (document.hidden) return;
          simulation.board.tick();
          simulation.generation++;
          paint();
        }, 310);
    });
    observer.observe(ref.current!);
    return () => {
      entry?.removeEventListener("pointerenter", launch);
      entry?.removeEventListener("focus", launch);
      observer.disconnect();
      clearInterval(timer);
    };
  }, [theme, paused, simulation]);
  const label = paused ? "Play Game of Life" : "Pause Game of Life";
  function ink(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.floor((72 * (e.clientX - rect.left)) / rect.width);
    const y = Math.floor((64 * (e.clientY - rect.top)) / rect.height);
    if (x < 2 || x >= 70 || y < 2 || y >= 62) return;
    simulation.board.seed(x - 1, y - 1, rPentomino);
    paint();
  }
  return (
    <>
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        style={{ position: "absolute" }}
      >
        <defs>
          <clipPath id={clipId} clipPathUnits="objectBoundingBox">
            <path ref={outline} transform="scale(0.013888889 0.015625)" />
          </clipPath>
        </defs>
      </svg>
      <div className="lifeRelief" style={{ clipPath: "url(#" + clipId + ")" }}>
        {children}
      </div>
      <canvas
        ref={ref}
        className={"lifeStudy" + (drawing ? " drawing" : "")}
        width={864}
        height={768}
        aria-hidden="true"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          ink(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons) ink(e);
        }}
      />
      <div
        className="lifeControls"
        role="group"
        aria-label="Conway’s Game of Life"
      >
        <span className="sr-only" ref={counter}>
          GEN 0000
        </span>
        <button
          title={label}
          aria-label={label}
          onClick={() => {
            pausedForSession = !paused;
            pause(!paused);
          }}
        >
          {paused ? <Play /> : <Pause />}
        </button>
        <button
          title="Draw cells"
          aria-label="Draw cells"
          aria-pressed={drawing}
          onClick={() => draw(!drawing)}
        >
          <Pencil />
        </button>
        <button
          title="Reset cells"
          aria-label="Reset cells"
          onClick={() => {
            simulation.board = colony();
            simulation.generation = 0;
            paint();
          }}
        >
          <RotateCcw />
        </button>
      </div>
    </>
  );
}
