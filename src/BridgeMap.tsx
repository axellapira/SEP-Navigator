import { useEffect, useRef } from "react";
import { data, useStore, colors, ink } from "./store";

type Vec = number[];
const subtract = (a: Vec, b: Vec) => a.map((val, i) => val - b[i]);
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: Vec) => {
  const length = Math.hypot(...v) || 1;
  return v.map((x) => x / length);
};
const cross = (a: Vec, b: Vec) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export default function BridgeMap({
  coords,
  left,
  right,
  winner,
  pick: choice,
  example = false,
}: {
  coords: Vec[];
  left: number;
  right: number;
  winner: number;
  pick?: number;
  example?: boolean;
}) {
  const pick = choice ?? winner;
  const canvas = useRef<HTMLCanvasElement>(null);
  const reset = useRef(() => {});
  const dark = useStore((s) => s.p.theme === "dark");
  useEffect(() => {
    const el = canvas.current!,
      ctx = el.getContext("2d")!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const palette = dark ? colors : ink;
    const text = dark ? "#e6eaf4" : "#271e1f",
      paper = dark ? "#090e18" : "white";
    const green = dark ? "#80e4b1" : "#116140",
      red = dark ? "#ff8585" : "#8c1515";
    const ids = [...new Set([left, right, winner, pick])];
    // Centre the camera on the true UMAP midpoint and turn the clue axis horizontal.
    const centre = coords[left].map((v, k) => (v + coords[right][k]) / 2);
    const xAxis = unit(subtract(coords[right], coords[left]));
    const normal = cross(xAxis, subtract(coords[winner], centre));
    const zAxis = unit(
      Math.hypot(...normal) > 1e-6
        ? normal
        : cross(xAxis, Math.abs(xAxis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]),
    );
    const yAxis = cross(zAxis, xAxis);
    const points = coords.map((v) => {
      const p = subtract(v, centre);
      return {
        x: dot(p, xAxis),
        y: dot(p, yAxis),
        z: dot(p, zAxis),
        u: 0,
        v: 0,
        depth: 0,
      };
    });
    // A turn around the clue axis keeps the winner and the player's pick distinct.
    let roll = 0,
      best = -Infinity;
    for (let i = -16; i <= 16; i++) {
      const r = (i * Math.PI) / 32;
      const y = (id: number) =>
        points[id].y * Math.cos(r) + points[id].z * Math.sin(r);
      // Keep the projected pick farther away even when much of its offset is depth.
      const projected = (id: number) => Math.hypot(points[id].x, y(id));
      if (pick !== winner && projected(pick) <= projected(winner)) continue;
      const score =
        pick === winner
          ? y(winner)
          : Math.min(
              Math.abs(y(pick)),
              y(winner),
              Math.abs(y(winner) - y(pick)),
            );
      if (score > best) {
        roll = r;
        best = score;
      }
    }
    let yaw = 0,
      pitch = 0,
      frame = 0,
      start = performance.now(),
      intro = !reduced.matches;
    let pointer: { id: number; x: number; y: number } | undefined;
    const scene = Math.max(...points.map((p) => Math.hypot(p.x, p.y, p.z)), 1);
    const radius = Math.max(
      ...ids.map((i) => Math.hypot(points[i].x, points[i].y, points[i].z)),
      1,
    );
    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    function draw(now: number) {
      frame = 0;
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(devicePixelRatio, 2);
      if (
        el.width !== Math.round(w * dpr) ||
        el.height !== Math.round(h * dpr)
      ) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const t =
        intro && !reduced.matches
          ? Math.min(1, Math.max(0, (now - start) / 1100))
          : 1;
      const ease = t * t * (3 - 2 * t);
      if (t === 1) intro = false;
      else schedule();
      const co = Math.cos(yaw + (1 - ease) * 0.75),
        si = Math.sin(yaw + (1 - ease) * 0.75);
      const cr = Math.cos(roll),
        sr = Math.sin(roll),
        cp = Math.cos(pitch),
        sp = Math.sin(pitch);
      for (const p of points) {
        const y = p.y * cr + p.z * sr,
          z = p.z * cr - p.y * sr;
        const depth = z * co - p.x * si;
        p.u = p.x * co + z * si;
        p.v = -(y * cp - depth * sp);
        p.depth = depth * cp + y * sp;
      }
      const cx = w / 2,
        cy = h / 2;
      const fit = Math.min(
        (cx - Math.min(w * 0.17, 110)) /
          Math.max(radius * 0.26, ...ids.map((i) => Math.abs(points[i].u))),
        (cy - 45) /
          Math.max(radius * 0.32, ...ids.map((i) => Math.abs(points[i].v))),
      );
      const scale =
        fit * Math.min(1, Math.min(cx, cy) / (scene * fit)) ** (1 - ease);
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        p.u = cx + p.u * scale;
        p.v = cy + p.v * scale;
        if (p.u < 0 || p.u > w || p.v < 0 || p.v > h) continue;
        const size = Math.max(1.6, Math.min(4, 2.8 + p.depth / radius));
        ctx.fillStyle = palette[data.nodes[i].c];
        ctx.globalAlpha = 0.18 + 0.36 / (1 + (Math.abs(p.depth) * scale) / 100);
        ctx.fillRect(p.u - size / 2, p.v - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
      function segment(
        x: number,
        y: number,
        u: number,
        v: number,
        color: string,
        dashed = false,
      ) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.4;
        ctx.setLineDash(dashed ? [4, 4] : []);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(u, v);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const a = points[left],
        b = points[right];
      segment(a.u, a.v, b.u, b.v, text);
      if (pick !== winner)
        segment(cx, cy, points[pick].u, points[pick].v, red, true);
      segment(cx, cy, points[winner].u, points[winner].v, green, true);
      ctx.fillStyle = paper;
      ctx.strokeStyle = text;
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
      const labels: { x: number; y: number; w: number; h: number }[] = [];
      for (const i of ids) {
        const p = points[i],
          color = i === winner ? green : i === pick ? red : text;
        ctx.fillStyle = paper;
        ctx.fillRect(p.u - 7, p.v - 7, 14, 14);
        ctx.fillStyle = color;
        ctx.fillRect(p.u - 4.5, p.v - 4.5, 9, 9);
        if (ease < 0.65) continue;
        const label = data.nodes[i].name;
        ctx.font =
          "600 " + (w < 500 ? 12 : 14) + "px 'DM Sans Variable', sans-serif";
        const lines: string[] = [];
        let line = "";
        for (const word of label.split(" ")) {
          if (line && ctx.measureText(line + " " + word).width > w * 0.38) {
            lines.push(line);
            line = "";
          }
          line += (line ? " " : "") + word;
        }
        lines.push(line);
        const width = Math.min(
          w - 8,
          Math.max(...lines.map((s) => ctx.measureText(s).width)) + 12,
        );
        const height = lines.length * 16 + 6;
        const x = Math.max(4, Math.min(w - width - 4, p.u - width / 2));
        let y = 0,
          loss = Infinity;
        for (let k = 3; k + height < h; k += 3) {
          let cost = Math.abs(k + height / 2 - p.v);
          if (k < p.v !== (i === winner || (i !== pick && p.v < cy)))
            cost += 12;
          for (const box of labels)
            if (
              x < box.x + box.w + 3 &&
              x + width + 3 > box.x &&
              k < box.y + box.h + 2 &&
              k + height + 2 > box.y
            )
              cost += 500;
          for (const id of ids) {
            const q = points[id];
            if (
              q.u > x - 9 &&
              q.u < x + width + 9 &&
              q.v > k - 9 &&
              q.v < k + height + 9
            )
              cost += 300;
          }
          if (cost < loss) {
            loss = cost;
            y = k;
          }
        }
        labels.push({ x, y, w: width, h: height });
        if (Math.abs(y + height / 2 - p.v) > height / 2 + 15)
          segment(p.u, p.v, x + width / 2, y + height / 2, color);
        ctx.fillStyle = paper;
        ctx.globalAlpha = 0.94;
        ctx.fillRect(x, y, width, height);
        ctx.globalAlpha = 1;
        ctx.fillStyle = color;
        ctx.textAlign = "center";
        lines.forEach((s, k) =>
          ctx.fillText(s, x + width / 2, y + 15 + k * 16, width - 8),
        );
      }
      el.dataset.view = intro ? "zoom" : yaw || pitch ? "rotated" : "fit";
    }
    function rotate(dx: number, dy: number) {
      intro = false;
      yaw += dx * 0.009;
      pitch = Math.max(-1.5, Math.min(1.5, pitch + dy * 0.009));
      schedule();
    }
    reset.current = () => {
      yaw = 0;
      pitch = 0;
      intro = !reduced.matches;
      start = performance.now();
      schedule();
    };
    el.onpointerdown = (e) => {
      if (pointer) return;
      pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    };
    el.onpointermove = (e) => {
      if (!pointer || e.pointerId !== pointer.id) return;
      rotate(e.clientX - pointer.x, e.clientY - pointer.y);
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    el.onlostpointercapture = () => {
      pointer = undefined;
    };
    el.onkeydown = (e) => {
      const delta: Record<string, [number, number]> = {
        ArrowLeft: [-16, 0],
        ArrowRight: [16, 0],
        ArrowUp: [0, -16],
        ArrowDown: [0, 16],
      };
      if (delta[e.key]) rotate(...delta[e.key]);
      else if (e.key === "Home") reset.current();
      else return;
      e.preventDefault();
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    schedule();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      el.onpointerdown =
        el.onpointermove =
        el.onlostpointercapture =
        el.onkeydown =
          null;
    };
  }, [coords, left, right, winner, pick, dark]);
  return (
    <figure className="bridgeMap">
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label={`3D UMAP. The line joins ${data.nodes[left].name} and ${data.nodes[right].name}. Best answer: ${data.nodes[winner].name}. ${example ? "Example." : choice === undefined ? "Time expired." : "Your pick: " + data.nodes[pick].name + "."} Use arrow keys to rotate and Home to reset.`}
      />
      <figcaption>
        <span>3D UMAP · Centre = 0% · Drag to rotate</span>
        <button onClick={() => reset.current()}>Reset view</button>
      </figcaption>
    </figure>
  );
}
