import { neighbourCounts } from "./graph.mjs";
import { useEffect, useRef, useState } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import {
  data,
  g,
  useSelection,
  useStore,
  colors,
  ink,
  focusEntry,
} from "./store";

type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const cellDistance = (a: Point, b: Point) =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export type RaceField = {
  current: number;
  target: number;
  options: number[];
  hint: number;
  preview: number;
  label: (i: number) => string;
  choose: (i: number) => void;
  trail: number[];
};
export default function Network() {
  const selection = useSelection();
  return <Field {...selection} />;
}
export function Field({
  pool,
  edges,
  active,
  local,
  race,
}: {
  pool: number[];
  edges: [number, number][];
  active: Set<number>;
  local: number | null;
  race?: RaceField;
}) {
  // Retain only the source layout, even when following several neighbours.
  const overview = useRef<{
    pool: number[];
    raw: Float32Array;
    w: number;
    h: number;
    z: number;
    x: number;
    y: number;
    sx: number;
    sy: number;
    cx: number;
    cy: number;
  } | null>(null);
  const adj = g.adj;
  const degree = (id: number) => data.nodes[id].incoming;
  const game = useRef(race);
  game.current = race;

  const resetField = useRef(() => {});
  const ref = useRef<HTMLCanvasElement>(null),
    controls = useRef((z: number) => {});
  const [tip, show] = useState<{ x: number; y: number; i: number } | null>(
    null,
  );

  const theme = useStore((s) => s.p.theme);
  const selected = useStore((s) => s.selected);
  const highlight = useRef<(i: number | null) => void>(() => {});
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d")!;
    const layer = document.createElement("canvas"),
      base = layer.getContext("2d")!;
    const dark = theme === "dark",
      palette = dark ? colors : ink;
    const ranked = pool.slice().sort((a, b) => degree(b) - degree(a));
    let w = 0,
      h = 0,
      z = 1,
      x = 0,
      y = 0,
      dpr = 1,
      frame = 0,
      dirty = true,
      moving = false,
      hover: number | null = null,
      chosen = selected;
    const points: Point[] = [],
      radii: number[] = [];
    const screen = (i: number) => ({
      x: points[i].x * z + x,
      y: points[i].y * z + y,
    });
    const size = (i: number) => radii[i] * Math.min(2, Math.sqrt(z));
    let revision = 0;
    const pointers = new Map<number, Point>();
    // Cache geometry in graph units. Only the camera transform changes on
    // zoom, so edges stay sharp without rebuilding 19k paths per wheel event.
    const outsideOnly = new Set(
      !game.current && local == null && pool.length < data.nodes.length
        ? pool.filter(
            (i) => adj[i].size && !neighbourCounts(adj, active, i).inside,
          )
        : [],
    );
    const groups = palette.map((col, k) => ({
      col,
      ids: pool.filter((i) => data.nodes[i].c === k),
      within: new Path2D(),
      cross: new Path2D(),
      center: { x: 0, y: 0 },
    }));
    function rebuildPaths() {
      for (const group of groups) {
        group.within = new Path2D();
        group.cross = new Path2D();
        const { ids, center } = group;
        if (!ids.length) continue;
        center.x = ids.reduce((sum, i) => sum + points[i].x, 0) / ids.length;
        center.y = ids.reduce((sum, i) => sum + points[i].y, 0) / ids.length;
      }
      for (const [a, b] of edges) {
        const k = data.nodes[a].c;
        const path = data.nodes[b].c === k ? groups[k].within : groups[k].cross;
        path.moveTo(points[a].x, points[a].y);
        path.lineTo(points[b].x, points[b].y);
      }
    }
    function paintLinks(c: CanvasRenderingContext2D) {
      c.clearRect(0, 0, w, h);
      const sparse = pool.length <= 90;
      c.save();
      c.translate(x, y);
      // Soften the background web as more of it crosses the viewport.
      if (pool.length > 400)
        c.globalAlpha = Math.max(0.38, 0.85 / Math.sqrt(z));
      c.scale(z, z);
      c.lineWidth = (sparse ? 1 : Math.min(0.8, 0.5 + z * 0.08)) / z;
      for (const { col, ids, center, within, cross } of groups) {
        if (!ids.length) continue;
        const light = c.createRadialGradient(
          center.x,
          center.y,
          0,
          center.x,
          center.y,
          Math.min(w, h) * 0.36,
        );
        light.addColorStop(0, col + (dark ? "20" : "12"));
        light.addColorStop(1, col + "00");
        c.fillStyle = light;
        c.fillRect(-x / z, -y / z, w / z, h / z);
        c.strokeStyle = col + (sparse ? "42" : local != null ? "32" : "16");
        c.stroke(cross);
        c.strokeStyle = col + (sparse ? "63" : local != null ? "50" : "39");
        c.stroke(within);
      }
      c.restore();
    }
    // Only links are cached. Paint each cell once from the current camera,
    // regardless of hover, pinch, or whether the worker is still running.
    function outlineCell(c: CanvasRenderingContext2D, a: Point, r: number) {
      c.strokeRect(a.x - r, a.y - r, 2 * r, 2 * r);
    }
    function paintNodes(c: CanvasRenderingContext2D, focus: number | null) {
      const neighbours = focus == null ? null : adj[focus];
      for (const { col, ids } of groups) {
        for (const i of ids) {
          const a = screen(i),
            r = size(i);
          if (a.x < -r || a.y < -r || a.x > w + r || a.y > h + r) continue;
          c.globalAlpha =
            neighbours && i !== focus && !neighbours.has(i) ? 0.35 : 1;
          if (r > 2.5) {
            c.fillStyle = dark ? "#090e18" : "#fffdf7";
            c.fillRect(a.x - r - 0.8, a.y - r - 0.8, 2 * r + 1.6, 2 * r + 1.6);
          }
          if (outsideOnly.has(i)) {
            c.fillStyle = dark ? "#101011" : "#fff";
            c.fillRect(a.x - r, a.y - r, r * 2, r * 2);
            c.strokeStyle = col;
            c.lineWidth = 1.25;
            outlineCell(c, a, r);
            continue;
          }
          c.fillStyle = col + (r < 1.8 ? "b0" : "ff");
          c.fillRect(a.x - r, a.y - r, 2 * r, 2 * r);
        }
      }
      c.globalAlpha = 1;
    }
    let labels: number[][] = [];
    // Keep D3 in simulation coordinates. Moving the camera never changes
    // the forces. While dragging, freeze the projection under the pointer.
    const split = !!canvas.closest(".splitGraph") || !!game.current;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let held: number | null = null,
      grabbed: number | null = null,
      running = false;
    let sx = 1,
      sy = 1,
      cx = 0,
      cy = 0,
      fit = true,
      ack = 0;
    const worker = new Worker(new URL("./field.worker.mjs", import.meta.url), {
      type: "module",
    });
    const warm = pool.length === data.nodes.length;
    const saved =
      local == null &&
      overview.current?.pool.length === pool.length &&
      pool.every((id, j) => overview.current!.pool[j] === id)
        ? overview.current
        : null;
    if (local == null) overview.current = null;
    const raw = saved?.raw ?? new Float32Array(pool.length * 2);
    const nodes = pool.map((id, j) => {
      const [x, y] = data.nodes[id].pos;
      const k = Math.sqrt(pool.length / data.nodes.length);
      if (!saved) {
        raw[2 * j] = x * k;
        raw[2 * j + 1] = y * k;
      }
      points[id] = { x: 0, y: 0 };
      return { id, x: raw[2 * j], y: raw[2 * j + 1] };
    });
    function project() {
      if (!w || !h || !pool.length) return;
      if (fit && held == null) {
        let minX = Infinity,
          maxX = -Infinity,
          minY = Infinity,
          maxY = -Infinity;
        for (let k = 0; k < raw.length; k += 2) {
          minX = Math.min(minX, raw[k]);
          maxX = Math.max(maxX, raw[k]);
          minY = Math.min(minY, raw[k + 1]);
          maxY = Math.max(maxY, raw[k + 1]);
        }
        const margin = game.current
            ? Math.min(w * 0.18, 115)
            : split
              ? 32
              : Math.min(w * 0.07, 68),
          pad = game.current ? Math.min(h * 0.2, 64) : split ? 33 : 86;
        const dx = Math.max(maxX - minX, 60),
          dy = Math.max(maxY - minY, 60);
        sx = Math.max(1, w - margin * 2) / dx;
        sy = Math.max(1, h - pad * 2) / dy;
        const cap = Math.min(sx, sy) * (pool.length > 30 ? 1.6 : 1.25);
        sx = Math.min(sx, cap);
        sy = Math.min(sy, cap);
        cx = w / 2 - ((minX + maxX) / 2) * sx;
        cy = h / 2 - ((minY + maxY) / 2) * sy;
      }
      pool.forEach((id, j) => {
        if (id === held) return;
        points[id].x = cx + raw[j * 2] * sx;
        points[id].y = cy + raw[j * 2 + 1] * sy;
      });
    }
    function send(type: string, extra = {}) {
      worker.postMessage({ type, ...extra });
    }
    worker.onmessage = ({ data: { positions, done, revision: applied } }) => {
      // A queued frame can predate the final drop. Acknowledge it without
      // drawing the old position over the newly released node.
      if (held === null && applied < revision) {
        ack = requestAnimationFrame(() => send("frame"));
        return;
      }
      raw.set(positions);
      running = !done || held != null;
      canvas.dataset.physics = running ? "moving" : "settled";
      project();
      if (!running) {
        rebuildPaths();
        change();
      } else schedule();
      // At most one pending frame, even when a phone falls behind.
      ack = requestAnimationFrame(() => send("frame"));
    };
    canvas.dataset.physics = saved ? "settled" : "moving";
    send("init", {
      nodes,
      edges,
      warm,
      reduce: reduced,
      restored: !!saved,
    });
    function visibility() {
      send("pause", { value: document.hidden });
    }
    document.addEventListener("visibilitychange", visibility);
    function drag(i: number, a: Point) {
      fit = false;
      const p = points[i];
      p.x = (Math.max(10, Math.min(w - 10, a.x)) - x) / z;
      p.y = (Math.max(10, Math.min(h - 10, a.y)) - y) / z;
      send("drag", {
        index: pool.indexOf(i),
        x: (p.x - cx) / sx,
        y: (p.y - cy) / sy,
        scale: Math.max(sx, sy) * z,
        revision: ++revision,
      });
      canvas.dataset.physics = "moving";
      canvas.dataset.dragging = String(i);
      running = true;
      schedule();
    }
    function release() {
      if (held !== null) {
        send("release");
      }
      delete canvas.dataset.dragging;
      held = null;
    }
    resetField.current = () => {
      canvas.dataset.physics = "moving";
      fit = true;
      send("restart");
    };
    function movingLinks() {
      // Draw every link in one stroke without allocating screen points per edge.
      const dense = pool.length > 400;
      ctx.strokeStyle = dense
        ? dark
          ? "#a6b6d424"
          : "#65564022"
        : dark
          ? "#a6b6d464"
          : "#76634462";
      ctx.lineWidth = dense ? 0.55 : 0.8;
      ctx.beginPath();
      for (const [a, b] of edges) {
        const u = points[a],
          v = points[b];
        ctx.moveTo(u.x * z + x, u.y * z + y);
        ctx.lineTo(v.x * z + x, v.y * z + y);
      }
      ctx.stroke();
    }
    function draw() {
      frame = 0;
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      if (running) movingLinks();
      else {
        if (dirty) {
          paintLinks(base);
          dirty = false;
        }
        ctx.drawImage(layer, 0, 0, w, h);
      }
      const play = game.current;
      const focus = held ?? hover ?? (play ? play.preview : (local ?? chosen));
      if (!play && focus != null && active.has(focus)) {
        const a = screen(focus);
        if (!running) {
          ctx.fillStyle = dark ? "#090e1899" : "#f7f4ebad";
          ctx.fillRect(0, 0, w, h);
        }
        ctx.strokeStyle = palette[data.nodes[focus].c];
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.48;
        ctx.beginPath();
        for (const j of adj[focus])
          if (active.has(j)) {
            const b = screen(j);
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
        ctx.stroke();
        ctx.globalAlpha = 1;
        outlineCell(ctx, a, size(focus) + 5);
      }
      paintNodes(
        ctx,
        !play && !running && focus != null && active.has(focus) ? focus : null,
      );
      if (play) {
        const hub = screen(play.current);
        for (const i of pool) {
          const a = screen(i);
          const goal = i === play.target,
            hot = i === play.hint || (i === focus && i !== play.current),
            here = i === play.current;
          if (!(goal || hot || here || play.trail.includes(i))) continue;
          ctx.strokeStyle = goal
            ? "#eca621"
            : hot
              ? "#24ae84"
              : dark
                ? "#fff"
                : "#27241e";
          ctx.lineWidth = goal || hot ? 3 : 1.5;
          if (goal || hot) {
            ctx.save();
            ctx.shadowColor = ctx.strokeStyle;
            ctx.shadowBlur = 7;
            ctx.beginPath();
            ctx.moveTo(hub.x, hub.y);
            ctx.lineTo(a.x, a.y);
            ctx.stroke();
            ctx.restore();
          }
          outlineCell(ctx, a, size(i) + 4);
          if (here || goal) {
            outlineCell(ctx, a, size(i) + 9);
          }
        }
      }
      const boxes: number[][] = (labels = []);
      const phone = w < 680;
      const limit = Math.min(
        60,
        Math.round((split ? (w * h) / 32500 : phone ? 8 : 18) * z) + 2,
      );
      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      ctx.lineWidth = 4;
      const focusVisible = focus != null && active.has(focus);
      const order = play
        ? [...new Set([play.target, play.hint, play.current, ...ranked])]
        : focusVisible
          ? [focus, ...ranked.filter((j) => adj[focus].has(j))]
          : ranked;
      for (const i of order) {
        if (i == null || !active.has(i)) continue;
        if (boxes.length >= limit) break;
        const a = screen(i),
          s = size(i),
          n = data.nodes[i],
          big = degree(i) >= 75 && w > 520;
        if (a.x < 0 || a.x > w || a.y < 0 || a.y > h) continue;
        const close = z > 1.2 || pool.length <= 90 || i === local;
        const fontSize = big ? 16 : phone ? (close ? 13 : 11) : close ? 14 : 13;
        ctx.font = big
          ? '500 16px "Source Serif 4 Variable", Georgia'
          : "500 " + fontSize + 'px "DM Sans Variable", sans-serif';
        let text = play ? play.label(i) : n.name;
        let half = ctx.measureText(text).width / 2;
        const maxWidth = Math.min(w - 28, close ? 310 : w * 0.5);
        if (half * 2 > maxWidth) {
          if (!close || maxWidth < 60) continue;
          let end = Math.floor((text.length * maxWidth) / (half * 2));
          while (
            end > 0 &&
            ctx.measureText(text.slice(0, end) + "…").width > maxWidth
          )
            end--;
          text = text.slice(0, end).trimEnd() + "…";
          half = ctx.measureText(text).width / 2;
        }
        const top = split ? fontSize + 4 : phone ? 75 : 55;
        const bottom = h - (split ? 7 : phone ? 64 : 124);
        const gap = s + 6;
        const above = a.y - gap,
          below = a.y + gap + fontSize;
        const candidates = close ? [above, below] : [above];
        for (const yy of candidates) {
          if (yy < top || yy > bottom) continue;
          const right = w - (yy > h - 185 ? 58 : 8);
          const xx = close
            ? Math.max(half + 8, Math.min(right - half, a.x))
            : a.x;
          if (xx + half > right || xx - half < 8 || Math.abs(xx - a.x) > half)
            continue;
          if (
            boxes.some(
              ([u, v, l]) =>
                Math.abs(u - xx) < half + l + 12 &&
                Math.abs(v - yy) < (close ? fontSize + 9 : phone ? 32 : 39),
            )
          )
            continue;
          if (
            !play &&
            pool.length <= 90 &&
            i !== focus &&
            pool.some((j) => {
              if (i === j) return false;
              const b = screen(j),
                r = size(j) + 2;
              return (
                Math.abs(b.x - xx) < half + r &&
                b.y > yy - fontSize - r &&
                b.y < yy + r + 3
              );
            })
          )
            continue;
          boxes.push([xx, yy, half, i]);
          ctx.strokeStyle = dark ? "#0b101dfa" : "#fffdf8fa";
          ctx.strokeText(text, xx, yy);
          ctx.fillStyle = dark ? "#f4f7ff" : "#16243a";
          ctx.fillText(text, xx, yy);
          break;
        }
      }
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    highlight.current = (i) => {
      chosen = i;
      schedule();
    };
    function change() {
      dirty = true;
      schedule();
    }
    function resize() {
      if (w === canvas.clientWidth && h === canvas.clientHeight) return;
      const oldW = w,
        oldH = h;
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      if (!w || !h) return;
      dpr = Math.min(2, devicePixelRatio, Math.sqrt(3200000 / (w * h)));
      for (const c of [ctx, base]) {
        c.canvas.width = w * dpr;
        c.canvas.height = h * dpr;
        c.scale(dpr, dpr);
      }
      release();
      grabbed = null;
      fit = true;
      pool.forEach((i) => {
        const density = Math.min(1, Math.sqrt((w * h) / (pool.length * 880)));
        radii[i] =
          Math.max(
            w < 460 ? 1.15 : 1.6,
            Math.min(degree(i) * 0.25, 15) * density,
          ) + (i === local ? 4 : 0);
        if (game.current)
          radii[i] = i === local ? 13 : Math.max(5, Math.min(9, radii[i]));
        if (pool.length <= 90 || outsideOnly.has(i))
          radii[i] = Math.max(4, radii[i]);
      });
      if (saved && !oldW && !oldH) {
        z = saved.z;
        x = (saved.x * w) / saved.w;
        y = (saved.y * h) / saved.h;
        if (w === saved.w && h === saved.h) {
          fit = false;
          ({ sx, sy, cx, cy } = saved);
        }
        project();
        rebuildPaths();
        change();
        return;
      }
      project();
      if (oldW && oldH && z > 1) {
        x *= w / oldW;
        y *= h / oldH;
        rebuildPaths();
        zoom(1);
      } else zoom(0);
    }
    function zoom(f: number, u = w / 2, v = h / 2) {
      if (!f) {
        fit = true;
        project();
        rebuildPaths();
      } else fit = false;
      const next = f ? Math.max(1, Math.min(16, z * f)) : 1;
      x = Math.min(0, Math.max(w * (1 - next), u - ((u - x) * next) / z));
      y = Math.min(0, Math.max(h * (1 - next), v - ((v - y) * next) / z));
      z = next;
      // Keep a wheel-anchored highlight stable until the pointer leaves it.
      if (
        hover != null &&
        cellDistance(screen(hover), { x: u, y: v }) > size(hover) + 4
      )
        hover = null;
      show(hover == null ? null : { ...screen(hover), i: hover });
      change();
    }
    controls.current = (factor) => {
      // In sparse maps the viewport centre can be empty. Keep the closest
      // visible entry under the same point through repeated + clicks.
      if (factor > 1 && pool.length <= 90) {
        const centre = { x: w / 2, y: h / 2 };
        let anchor = centre,
          best = Infinity;
        for (const i of pool) {
          const p = screen(i);
          if (p.x < 0 || p.y < 0 || p.x > w || p.y > h) continue;
          const d = distance(p, centre);
          if (d < best) {
            best = d;
            anchor = p;
          }
        }
        zoom(factor, anchor.x, anchor.y);
      } else zoom(factor);
    };
    function hit(a: Point, touch: boolean, dragTarget = false) {
      const hot = game.current;
      if (hot) {
        for (const i of [hot.target, hot.hint]) {
          if (active.has(i) && cellDistance(a, screen(i)) <= size(i) + 8)
            return i;
        }
      }
      if (local !== null && cellDistance(a, screen(local)) <= size(local))
        return local;
      let best = dragTarget ? (touch ? 5 : 4) : touch ? 14 : 4,
        id = null;
      for (const i of pool) {
        const d = cellDistance(a, screen(i)) - size(i);
        if (d < best) {
          id = i;
          best = d;
        }
      }
      if (best <= 0) return id;
      for (const [x, y, half, i] of labels)
        if (Math.abs(x - a.x) <= half + 3 && a.y >= y - 15 && a.y <= y + 3)
          return i;
      return id;
    }
    const pos = (e: PointerEvent) => ({ x: e.offsetX, y: e.offsetY });
    let start: Point;
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      start = pos(e);
      show(null);
      hover = null;
      grabbed =
        pointers.size || !w
          ? null
          : hit(start, e.pointerType === "touch", true);
      if (pointers.size) {
        release();
        schedule();
      }
      pointers.set(e.pointerId, start);
      moving = pointers.size > 1;
    };
    canvas.onpointermove = (e) => {
      const a = pos(e),
        prev = pointers.get(e.pointerId);
      if (!prev) {
        if (e.pointerType === "touch") return;
        if (!w) return;
        const i = hit(a, false);
        if (i !== hover) {
          hover = i;
          show(i == null ? null : { ...screen(i), i });
          canvas.style.cursor = i == null ? "grab" : "pointer";
          schedule();
        }
        return;
      }
      if (distance(a, start) > 4) moving = true;
      if (!moving) return;
      const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
      pointers.set(e.pointerId, a);
      if (grabbed != null && !other) {
        held = grabbed;
        drag(held, a);
        return;
      }
      if (other)
        zoom(
          distance(a, other) / Math.max(1, distance(prev, other)),
          (a.x + other.x) / 2,
          (a.y + other.y) / 2,
        );
      else {
        x += a.x - prev.x;
        y += a.y - prev.y;
        zoom(1);
      }
    };
    canvas.onpointerup = (e) => {
      const pressed = grabbed;
      if (held !== null) drag(held, pos(e));
      pointers.delete(e.pointerId);
      release();
      grabbed = null;
      schedule();
      if (!moving) {
        if (!w) return;
        const i = pressed ?? hit(pos(e), e.pointerType === "touch");
        hover = null;
        if (i != null) {
          show(null);
          if (game.current) game.current.choose(i);
          else focusEntry(i);
        }
      }
    };
    canvas.onpointercancel = (e) => {
      pointers.delete(e.pointerId);
      release();
      grabbed = null;
      schedule();
    };
    canvas.onpointerleave = () => {
      show(null);
      hover = null;
      schedule();
    };
    canvas.onwheel = (e) => {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.002), e.offsetX, e.offsetY);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    let alive = true;
    document.fonts.ready.then(() => {
      if (alive) schedule();
    });
    return () => {
      if (!race && local == null && useStore.getState().local != null)
        overview.current = {
          pool,
          raw: raw.slice(),
          w,
          h,
          z,
          x,
          y,
          sx,
          sy,
          cx,
          cy,
        };
      alive = false;
      worker.terminate();
      document.removeEventListener("visibilitychange", visibility);
      cancelAnimationFrame(ack);
      observer.disconnect();
      cancelAnimationFrame(frame);
      show(null);
    };
  }, [pool, edges, active, local, theme]);
  useEffect(
    () => highlight.current(selected),
    [selected, race?.hint, race?.preview, race?.label],
  );
  const counts = tip && neighbourCounts(adj, active, tip.i);
  return (
    <>
      {!pool.length && (
        <p className="emptyField">No entries in this selection.</p>
      )}
      <canvas
        data-count={pool.length}
        ref={ref}
        aria-label="Citation network. Search articles to navigate by keyboard."
      />
      {tip && (
        <div
          className="tip panel"
          style={{
            left: Math.max(
              10,
              Math.min(
                tip.x + 14,
                (ref.current?.clientWidth ?? innerWidth) - 250,
              ),
            ),
            top: Math.max(
              10,
              Math.min(
                tip.y - 68,
                (ref.current?.clientHeight ?? innerHeight) - 80,
              ),
            ),
          }}
        >
          {race ? race.label(tip.i) : data.nodes[tip.i].name}
          <small>
            {counts && counts.outside
              ? counts.inside + " here · " + counts.outside + " outside"
              : adj[tip.i].size + " connections"}
          </small>
        </div>
      )}
      <div className="zoom panel">
        <button
          title="Stir the field"
          aria-label="Stir the field"
          onClick={() => resetField.current()}
        >
          {race ? "Stir" : "∿"}
        </button>
        {[
          [1.5, Plus, "Zoom in"],
          [0.6667, Minus, "Zoom out"],
          [0, Maximize, "Fit graph"],
        ].map(([z, Icon, title]: any) => (
          <button
            key={title}
            title={title}
            aria-label={title}
            onClick={() => controls.current(z)}
          >
            {race ? title : <Icon />}
          </button>
        ))}
      </div>
    </>
  );
}
