import { useEffect, useRef, useState } from "react";
import { Maximize, Minus, Plus, Play, Pause } from "lucide-react";
import { data, g, colors, ink, byId, useStore } from "./store";

type Vec = [number, number, number];
type Dot = { x: number; y: number; depth: number; id: number };
type Box = { x: number; y: number; w: number; id: number };
const initial = () => ({ yaw: -0.76, pitch: 0.42, zoom: 1 });
const bounded = (z: number) => Math.min(12, Math.max(1, z));
export default function IdeaCloud({
  coords,
  pca,
  highlight,
  active,
  selected,
  choose,
  related,
  names,
  other,
}: {
  coords: Vec[];
  pca: boolean;
  highlight: number | null;
  active: Set<number>;
  selected: number;
  choose: (j: number) => void;
  related: number[];
  names?: string[];
  other?: number;
}) {
  const compare = !!names;
  const canvas = useRef<HTMLCanvasElement>(null);
  const theme = useStore((s) => s.p.theme),
    saved = useStore((s) => s.p.saved);
  const view = useRef(initial());
  const [zoom, display] = useState(1);
  const [hover, point] = useState<number | null>(null);
  const redraw = useRef(() => {});
  const [orbit, spin] = useState(false);
  useEffect(() => {
    if (!orbit) return;
    let frame = 0,
      last = 0;
    const tick = (time: number) => {
      if (time - last >= 32) {
        view.current.yaw += Math.min(time - last, 65) * 0.00025;
        last = time;
        redraw.current();
      }
      frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) frame = requestAnimationFrame(tick);
    });
    observer.observe(canvas.current!);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [orbit]);
  function reset() {
    spin(false);
    view.current = initial();
    display(1);
    point(null);
    redraw.current();
  }
  function magnify(f: number) {
    const v = view.current;
    v.zoom = bounded(v.zoom * f);
    display(v.zoom);
    redraw.current();
  }
  // Keep the same camera when comparing layouts of the same articles.
  useEffect(reset, [active, compare]);
  const previous = useRef(coords);
  const tween = useRef<{ from: Vec[]; start: number } | null>(null);
  useEffect(() => {
    if (
      previous.current !== coords &&
      !compare &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      tween.current = { from: previous.current, start: performance.now() };
    } else tween.current = null;
    previous.current = coords;
  }, [coords, compare]);
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d")!;
    const dark = theme === "dark",
      palette = dark ? colors : ink;
    const text = dark ? "#eee8df" : "#211d1a",
      paper = dark ? "#171719" : "#fff";
    const savedIds = new Set(byId(saved));
    const dots: Dot[] = coords.map((_, id) => ({ id, x: 0, y: 0, depth: 0 }));
    const order = dots.filter((p) => active.has(p.id)),
      boxes: Box[] = [];
    const priority = [
      ...new Set([
        selected,
        other ?? selected,
        ...related,
        ...g.search("", 240),
      ]),
    ];
    const pointers = new Map<number, Vec>();
    let frame = 0,
      dragged = false;
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(render);
    };
    redraw.current = schedule;
    function render() {
      frame = 0;
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      const dpr = Math.min(2, devicePixelRatio, Math.sqrt(2600000 / (w * h)));
      if (
        el.width !== Math.round(w * dpr) ||
        el.height !== Math.round(h * dpr)
      ) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      const { yaw, pitch, zoom } = view.current;
      const co = Math.cos(yaw),
        si = Math.sin(yaw),
        cp = Math.cos(pitch),
        sp = Math.sin(pitch);
      // Rotate in world space, then project from a camera 3.6 units away.
      function project([x, y, z]: Vec, pt: Dot) {
        const u = x * co + z * si,
          v = z * co - x * si;
        pt.depth = v * cp + y * sp;
        const scale = 3.6 / (3.6 - pt.depth);
        pt.x = u * scale;
        pt.y = -(y * cp - v * sp) * scale;
        return pt;
      }
      // Fit the projected bounds at every angle. Zoom toward the selection.
      let left = Infinity,
        right = -Infinity,
        top = Infinity,
        bottom = -Infinity;
      function include(p: Dot) {
        left = Math.min(left, p.x);
        right = Math.max(right, p.x);
        top = Math.min(top, p.y);
        bottom = Math.max(bottom, p.y);
      }
      const motion = tween.current;
      if (motion) {
        const t = Math.min(1, (performance.now() - motion.start) / 480);
        const eased = t * t * (3 - 2 * t);
        const position: Vec = [0, 0, 0];
        for (const p of order) {
          const a = motion.from[p.id],
            b = coords[p.id];
          for (let k = 0; k < 3; k++)
            position[k] = a[k] + (b[k] - a[k]) * eased;
          include(project(position, p));
        }
        if (t < 1) schedule();
        else tween.current = null;
      } else for (const p of order) include(project(coords[p.id], p));
      const temp = { x: 0, y: 0, depth: 0, id: -1 };
      if (compare)
        for (const v of [
          [-0.5, -0.5, -0.5],
          [0.5, -0.5, -0.5],
          [-0.5, 0.5, -0.5],
          [-0.5, -0.5, 0.5],
          [0.5, 0.5, 0.5],
          [0.5, 0.5, -0.5],
          [-0.5, 0.5, 0.5],
          [0.5, -0.5, 0.5],
        ] as Vec[])
          include(project(v, temp));
      const span =
        zoom *
        Math.min(
          (w - (compare ? 74 : 44)) / Math.max(0.15, right - left),
          (h - (compare ? 72 : 52)) / Math.max(0.15, bottom - top),
        );
      const selectedPoint = dots[selected];
      const cx =
        selectedPoint.x +
        ((left + right) / 2 - selectedPoint.x) / (zoom * zoom);
      const cy =
        selectedPoint.y +
        ((top + bottom) / 2 - selectedPoint.y) / (zoom * zoom);
      function screen(p: Dot) {
        p.x = w / 2 + (p.x - cx) * span;
        p.y = h / 2 + (p.y - cy) * span;
        return p;
      }
      for (const p of order) screen(p);
      const proj = (v: Vec) =>
        screen(project(v, { x: 0, y: 0, depth: 0, id: -1 }));
      const line = (a: Dot, b: Dot) => {
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
      };

      order.sort((a, b) => a.depth - b.depth);
      c.strokeStyle = text;
      c.lineWidth = 1;
      c.beginPath();
      c.globalAlpha = dark ? 0.16 : 0.12;
      const floor = compare ? -0.5 : -0.4;
      for (let k = -5; k <= 5; k++) {
        const t = k / 10;
        line(proj([t, floor, -0.5]), proj([t, floor, 0.5]));
        line(proj([-0.5, floor, t]), proj([0.5, floor, t]));
      }
      c.stroke();
      const labels: { text: string; x: number; y: number; color: string }[] =
        [];
      boxes.length = 0;
      if (pca) {
        const mid = proj([0, 0, 0]);
        for (let k = 0; k < 3; k++) {
          const color = (
            dark
              ? ["#ff9898", "#76c8c4", "#d7adff"]
              : ["#8c1515", "#006661", "#654096"]
          )[k];
          for (const sign of [-1, 1]) {
            const end: Vec = [0, 0, 0];
            end[k] = sign * 0.48;
            const tip = proj(end);
            c.globalAlpha = 0.56;
            c.strokeStyle = color;
            c.beginPath();
            c.setLineDash(sign === 1 ? [] : [4, 4]);
            line(mid, tip);
            c.stroke();
            const x = Math.max(2, Math.min(w - 34, tip.x - 15));
            let y = Math.max(2, Math.min(h - 24, tip.y - 11));
            for (const b of boxes)
              if (Math.abs(b.x - x) < 34 && Math.abs(b.y - y) < 23)
                y += y < h / 2 ? 24 : -24;
            if (zoom === 1) {
              boxes.push({ x, y, w: 32, id: -1 });
              labels.push({
                x,
                y,
                text: (sign === 1 ? "+" : "−") + "XYZ"[k],
                color,
              });
            }
          }
        }
        c.setLineDash([]);
        c.strokeStyle = text;
      }
      if (names) {
        const origin = proj([-0.5, -0.5, -0.5]);
        const accents = dark
          ? ["#ff9898", "#76c8c4", "#d7adff"]
          : ["#8c1515", "#006661", "#654096"];
        for (let k = 0; k < 3; k++) {
          const a = (k + 1) % 3,
            b = (k + 2) % 3;
          c.strokeStyle = text;
          c.globalAlpha = 0.18;
          c.beginPath();
          for (const side of [1, 2, 3]) {
            const start: Vec = [-0.5, -0.5, -0.5];
            if (side & 1) start[a] = 0.5;
            if (side & 2) start[b] = 0.5;
            const end: Vec = [...start];
            end[k] = 0.5;
            line(proj(start), proj(end));
          }
          c.stroke();
          const end: Vec = [-0.5, -0.5, -0.5];
          end[k] = 0.5;
          const p = proj(end);
          c.strokeStyle = accents[k];
          c.globalAlpha = 0.9;
          c.lineWidth = 1.8;
          c.beginPath();
          line(origin, p);
          c.stroke();
          const intercept: Vec = [...end];
          intercept[k] = coords[selected][k];
          const elbow: Vec = [...intercept];
          elbow[a] = coords[selected][a];
          c.lineWidth = 1;
          c.setLineDash([3, 4]);
          c.globalAlpha = 0.65;
          c.beginPath();
          line(proj(intercept), proj(elbow));
          line(proj(elbow), selectedPoint);
          c.stroke();
          c.setLineDash([]);
          c.font = "bold 13px 'DM Sans Variable', sans-serif";
          let label = names[k];
          while (
            label.length > 2 &&
            c.measureText(label).width > Math.min(200, w * 0.36)
          )
            label = label.slice(0, -1);
          if (label !== names[k]) label += "…";
          const width = c.measureText(label).width + 14;
          const x = Math.max(2, Math.min(w - width - 2, p.x - width / 2));
          let y = Math.max(
            3,
            Math.min(h - 25, p.y + (p.y < origin.y ? -26 : 5)),
          );
          for (const other of boxes)
            if (
              Math.abs(other.y - y) < 24 &&
              other.x < x + width &&
              x < other.x + other.w
            )
              y += y > h / 2 ? -25 : 25;
          boxes.push({ x, y, w: width, id: -1 });
          labels.push({ x, y, text: label, color: accents[k] });
        }
        c.strokeStyle = text;
      } else {
        c.globalAlpha = 0.5;
        c.beginPath();
        c.setLineDash([3, 4]);
        for (const j of related) line(selectedPoint, dots[j]);
        c.stroke();
        c.setLineDash([]);
      }
      const visible = (p: Dot) => p.x >= 0 && p.y >= 0 && p.x < w && p.y < h;
      for (const p of order) {
        if (!visible(p)) continue;
        const near = related.includes(p.id);
        const size = near
          ? 7
          : Math.max(
              1.5,
              (w < 400 ? 3.5 : 5) * (1 + p.depth * 0.8) * Math.sqrt(zoom),
            );
        c.fillStyle = palette[data.nodes[p.id].c];
        const dim = highlight !== null && data.nodes[p.id].c !== highlight;
        c.globalAlpha = dim
          ? 0.09
          : near || highlight !== null
            ? 1
            : Math.min(0.98, Math.max(0.28, 0.78 + p.depth));
        c.fillRect(p.x - size / 2, p.y - size / 2, size, size);
        if (!dim && size >= 4) {
          const d = size * 0.28;
          c.fillStyle = "rgba(0,0,0,.32)";
          c.fillRect(p.x + size / 2 - d, p.y - size / 2, d, size);
          c.fillStyle = "rgba(255,255,255,.44)";
          c.fillRect(p.x - size / 2, p.y - size / 2, size, d);
        }
        if (savedIds.has(p.id))
          c.strokeRect(
            p.x - size / 2 - 2,
            p.y - size / 2 - 2,
            size + 4,
            size + 4,
          );
      }
      c.globalAlpha = 1;
      if (other != null && other !== selected) {
        const target = dots[other];
        c.strokeStyle = dark ? "#84eee4" : "#006661";
        c.lineWidth = 1.6;
        c.beginPath();
        line(selectedPoint, target);
        c.stroke();
        c.strokeRect(target.x - 7, target.y - 7, 14, 14);
        c.lineWidth = 1;
      }
      const { x, y } = selectedPoint;
      c.fillStyle = palette[data.nodes[selected].c];
      c.fillRect(x - 4, y - 4, 8, 8);
      c.lineWidth = 2;
      c.strokeStyle = paper;
      c.strokeRect(x - 5, y - 5, 10, 10);
      c.lineWidth = 1;
      c.strokeStyle = text;
      c.strokeRect(x - 7, y - 7, 14, 14);

      c.font = "500 12px 'DM Sans Variable', sans-serif";
      for (const id of priority) {
        if (!active.has(id)) continue;
        if (
          highlight !== null &&
          data.nodes[id].c !== highlight &&
          id !== selected &&
          id !== other
        )
          continue;
        const p = dots[id];
        if (!visible(p)) continue;
        let name = data.nodes[id].name;
        if (id !== selected && id !== other && name.length > 26) continue;
        let width = c.measureText(name).width + 12;
        if (width > w - 8) {
          while (name.length > 1 && c.measureText(name + "…").width > w - 20)
            name = name.slice(0, -1);
          name += "…";
          width = w - 8;
        }
        const l = Math.max(4, Math.min(p.x - width / 2, w - width - 4)),
          t = p.y > 36 ? p.y - 32 : p.y + 11;
        if (
          id !== selected &&
          l < x + 14 &&
          l + width > x - 14 &&
          t < y + 14 &&
          t + 20 > y - 14
        )
          continue;
        if (
          boxes.some(
            (b) =>
              l < b.x + b.w + 8 &&
              l + width > b.x - 8 &&
              Math.abs(t - b.y) < 25,
          )
        )
          continue;
        boxes.push({ x: l, y: t, w: width, id });
        c.fillStyle = id === selected ? (dark ? "#ff9999" : "#8c1515") : paper;
        c.fillRect(l, t, width, 20);
        c.fillStyle = id === selected ? paper : text;
        c.fillText(name, l + 6, t + 14);
        if (boxes.length - labels.length >= (dragged ? 1 : w < 420 ? 4 : 8))
          break;
      }
      c.font = "bold 13px 'DM Sans Variable', sans-serif";
      for (const label of labels) {
        const width = c.measureText(label.text).width + 14;
        c.fillStyle = label.color;
        c.fillRect(label.x, label.y, width, 22);
        c.fillStyle = paper;
        c.fillText(label.text, label.x + 7, label.y + 16);
      }
    }
    function hit(e: PointerEvent) {
      const r = el.getBoundingClientRect(),
        x = e.clientX - r.left,
        y = e.clientY - r.top;
      for (const b of boxes)
        if (b.id >= 0 && x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + 20)
          return b.id;
      if (
        Math.abs(x - dots[selected].x) < 7 &&
        Math.abs(y - dots[selected].y) < 7
      )
        return selected;
      let best = e.pointerType === "touch" ? 324 : 100,
        id = null;
      for (let k = order.length - 1; k >= 0; k--) {
        const p = order[k],
          d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < best) {
          id = p.id;
          best = d;
        }
      }
      return id;
    }
    function rotate(dx: number, dy: number) {
      const v = view.current;
      v.yaw += dx * 0.009;
      v.pitch = Math.max(-1.48, Math.min(1.48, v.pitch + dy * 0.009));
      schedule();
    }
    function down(e: PointerEvent) {
      if (e.button !== 0) return;
      spin(false);
      point(null);
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, [e.clientX, e.clientY, 0]);
      dragged = pointers.size > 1;
    }
    function move(e: PointerEvent) {
      const p = pointers.get(e.pointerId);
      if (!p) {
        if (e.pointerType === "mouse" && !pointers.size) point(hit(e));
        return;
      }
      const dx = e.clientX - p[0],
        dy = e.clientY - p[1];
      if (!dragged && Math.hypot(dx, dy) < 4) return;
      dragged = true;
      if (pointers.size === 1) rotate(dx, dy);
      else {
        const q = [...pointers.values()].find((v) => v !== p)!;
        magnify(
          Math.hypot(q[0] - e.clientX, q[1] - e.clientY) /
            Math.max(1, Math.hypot(q[0] - p[0], q[1] - p[1])),
        );
      }
      p[0] = e.clientX;
      p[1] = e.clientY;
    }
    function up(e: PointerEvent) {
      if (!pointers.delete(e.pointerId)) return;
      if (!dragged && e.type === "pointerup") {
        const id = hit(e);
        if (id != null) {
          point(null);
          choose(id);
        }
      }
      if (!pointers.size) {
        dragged = false;
        schedule();
      }
    }
    function key(e: KeyboardEvent) {
      const arrows: Record<string, [number, number]> = {
        ArrowRight: [14, 0],
        ArrowLeft: [-14, 0],
        ArrowUp: [0, -14],
        ArrowDown: [0, 14],
      };
      if (arrows[e.key]) rotate(...arrows[e.key]);
      else if (e.key === "Home") reset();
      else if (e.key === "+" || e.key === "=") magnify(1.4);
      else if (e.key === "-") magnify(1 / 1.4);
      else return;
      e.preventDefault();
    }
    const ob = new ResizeObserver(schedule);
    ob.observe(el);
    schedule();
    el.onpointerdown = down;
    el.onpointermove = move;
    el.onpointerup = up;
    el.onpointercancel = up;
    el.onlostpointercapture = up;
    el.onkeydown = key;
    return () => {
      ob.disconnect();
      cancelAnimationFrame(frame);
      el.onpointerdown =
        el.onpointerup =
        el.onpointermove =
        el.onpointercancel =
        el.onlostpointercapture =
        el.onkeydown =
          null;
    };
  }, [
    coords,
    pca,
    highlight,
    selected,
    theme,
    saved,
    related,
    compare,
    names,
    other,
    choose,
    active,
  ]);
  return (
    <div className="mapPlot">
      <canvas
        ref={canvas}
        data-count={active.size}
        tabIndex={0}
        aria-label={
          "3D article map. " +
          (pca
            ? "Principal components. "
            : names
              ? names.join(", ") + ". "
              : "") +
          "Drag or use arrow keys to rotate. Home resets the view."
        }
        onPointerLeave={() => point(null)}
      />
      <div className="mapScale">
        <button
          aria-label={orbit ? "Pause orbit" : "Orbit map"}
          title={orbit ? "Pause orbit" : "Orbit map"}
          onClick={() => spin(!orbit)}
        >
          {orbit ? <Pause /> : <Play />}
        </button>
        <button
          aria-label="Zoom out of ideas"
          disabled={zoom <= 1}
          onClick={() => magnify(0.5)}
        >
          <Minus />
        </button>
        <button
          aria-label="Reset idea map"
          title="Reset rotation and zoom"
          onClick={reset}
        >
          <Maximize />
        </button>
        <button
          aria-label="Zoom into ideas"
          disabled={zoom >= 12}
          onClick={() => magnify(2)}
        >
          <Plus />
        </button>
      </div>
      <small title={data.nodes[hover ?? selected].name}>
        {data.nodes[hover ?? selected].name}
      </small>
    </div>
  );
}
