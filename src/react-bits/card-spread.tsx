"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import "./card-spread.css";

export interface CardSpreadCard {
  id?: string;
  src: string;
  alt?: string;
}

export type CardSpreadTheme = "auto" | "light" | "dark";

export interface CardSpreadProps {
  cards?: CardSpreadCard[];
  cardWidth?: number;
  cardHeight?: number;
  cardRadius?: number;
  radius?: number;
  arc?: number;
  cardColor?: string;
  cardPadding?: number;
  borderColor?: string;
  shadow?: number;
  lift?: number;
  raiseScale?: number;
  push?: number;
  pushReach?: number;
  restOpacity?: number;
  restGrayscale?: number;
  restDim?: number;
  stiffness?: number;
  damping?: number;
  mass?: number;
  stagger?: number;
  fit?: boolean;
  maxScale?: number;
  interactive?: boolean;
  theme?: CardSpreadTheme;
  onCardClick?: (card: CardSpreadCard, index: number) => void;
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
}

type Scheme = "light" | "dark";

interface Surface {
  scheme: Scheme;
  page: string;
  ink: string;
}

interface Frame {
  width: number;
  height: number;
  pivotX: number;
  pivotY: number;
}

interface Spring {
  x: number;
  v: number;
}

interface Settings {
  count: number;
  angles: number[];
  step: number;
  orbit: number;
  cardWidth: number;
  cardHeight: number;
  lift: number;
  raiseScale: number;
  push: number;
  pushReach: number;
  restOpacity: number;
  restGrayscale: number;
  restDim: number;
  stiffness: number;
  damping: number;
  mass: number;
  stagger: number;
  pivotX: number;
  pivotY: number;
  scale: number;
  interactive: boolean;
  reduced: boolean;
}

interface CardState {
  turn: Spring;
  rise: Spring;
  dim: Spring;
  shown: number;
  top: number;
  order: number;
}

const DEG = Math.PI / 180;
const DEAL_TIME = 0.6;
const DEAL_HOLD = 0.16;
const LEAVE_DELAY = 90;

const PALETTES: Record<Scheme, { page: string; ink: string }> = {
  light: { page: "#FFFFFF", ink: "#0A0A0A" },
  dark: { page: "#0A0A0A", ink: "#FAFAFA" },
};

const DEFAULT_CARDS: CardSpreadCard[] = [
  {
    id: "atrium",
    src: "https://images.unsplash.com/photo-1449157291145-7efd050a4d0e?q=80&w=800&auto=format&fit=crop",
    alt: "Glass atrium seen from below",
  },
  {
    id: "spiral",
    src: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?q=80&w=800&auto=format&fit=crop",
    alt: "Corporate tower against an open sky",
  },
  {
    id: "vault",
    src: "https://images.unsplash.com/photo-1487958449943-2429e8be8625?q=80&w=800&auto=format&fit=crop",
    alt: "White concrete facade in daylight",
  },
  {
    id: "lattice",
    src: "https://images.unsplash.com/photo-1479839672679-a46483c0e7c8?q=80&w=800&auto=format&fit=crop",
    alt: "Repeating window lattice on a high rise",
  },
  {
    id: "terrace",
    src: "https://images.unsplash.com/photo-1518005020951-eccb494ad742?q=80&w=800&auto=format&fit=crop",
    alt: "Terraced building stepping into the sky",
  },
  {
    id: "arches",
    src: "https://images.unsplash.com/photo-1523217582562-09d0def993a6?q=80&w=800&auto=format&fit=crop",
    alt: "Row of arches along a shaded walkway",
  },
  {
    id: "canopy",
    src: "https://images.unsplash.com/photo-1470075801209-17f9ec0cada6?q=80&w=800&auto=format&fit=crop",
    alt: "Steel canopy over a public square",
  },
];

const join = (...parts: (string | false | null | undefined)[]) =>
  parts.filter(Boolean).join(" ");

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), high);

const smooth = (edge0: number, edge1: number, value: number) => {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

const entryCurve = (t: number) => 1 - Math.pow(1 - t, 4);

const useIsoLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

const subscribeToMotion = (notify: () => void) => {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

const readMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let colorContext: CanvasRenderingContext2D | null = null;

const toRgba = (value: string): [number, number, number, number] | null => {
  const direct = value.match(
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?/i,
  );
  if (direct) {
    const alpha =
      direct[4] === undefined
        ? 1
        : direct[4].endsWith("%")
          ? parseFloat(direct[4]) / 100
          : Number(direct[4]);
    return [Number(direct[1]), Number(direct[2]), Number(direct[3]), alpha];
  }
  if (!colorContext) {
    colorContext = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true });
  }
  if (!colorContext) return null;
  colorContext.clearRect(0, 0, 1, 1);
  colorContext.fillStyle = "rgba(0, 0, 0, 0)";
  colorContext.fillStyle = value;
  colorContext.fillRect(0, 0, 1, 1);
  const pixel = colorContext.getImageData(0, 0, 1, 1).data;
  return [pixel[0], pixel[1], pixel[2], pixel[3] / 255];
};

const readSurface = (element: HTMLElement, theme: CardSpreadTheme): Surface => {
  const view = element.ownerDocument.defaultView ?? window;
  const ink = view.getComputedStyle(element).color;
  const rgb = toRgba(ink);
  const scheme: Scheme =
    theme !== "auto"
      ? theme
      : rgb && (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255 > 0.5
        ? "dark"
        : "light";
  if (theme !== "auto") return { scheme, ...PALETTES[scheme] };
  let page: string | null = null;
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    const background = view.getComputedStyle(node).backgroundColor;
    const rgba = toRgba(background);
    if (rgba && rgba[3] > 0.98) {
      page = background;
      break;
    }
  }
  return { scheme, page: page ?? PALETTES[scheme].page, ink };
};

const measure = (
  span: number,
  radius: number,
  cardWidth: number,
  cardHeight: number,
  lift: number,
): Frame => {
  const half = cardWidth / 2;
  const reach = [-lift, cardHeight];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let step = 0; step <= 48; step += 1) {
    const angle = (-span / 2 + (span * step) / 48) * DEG;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const edge of [-half, half]) {
      for (const depth of reach) {
        const local = depth - radius;
        const x = edge * cos - local * sin;
        const y = edge * sin + local * cos;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  return {
    width: Math.max(maxX - minX, 1),
    height: Math.max(maxY - minY, 1),
    pivotX: -minX,
    pivotY: -minY,
  };
};

const shadowFor = (scheme: Scheme, strength: number, raised: boolean) => {
  if (strength <= 0) return "none";
  const gain = scheme === "dark" ? 2.2 : 1;
  const alpha = (value: number) => clamp(value * strength * gain, 0, 0.9).toFixed(3);
  return raised
    ? `0 2px 4px rgba(0, 0, 0, ${alpha(0.5)}), 0 26px 44px -14px rgba(0, 0, 0, ${alpha(1.5)})`
    : `0 1px 2px rgba(0, 0, 0, ${alpha(0.55)}), 0 10px 24px -8px rgba(0, 0, 0, ${alpha(1)})`;
};

class SpreadEngine {
  bases: (HTMLDivElement | null)[] = [];
  tops: (HTMLDivElement | null)[] = [];
  faces: (HTMLDivElement | null)[] = [];
  topFaces: (HTMLDivElement | null)[] = [];
  view: Window | null = null;
  settings: Settings | null = null;
  states: CardState[] = [];
  active: number | null = null;
  focused: number | null = null;
  dealStart = -1;
  dealt = false;
  frame = 0;
  last = 0;
  counter = 0;
  leaveTimer = 0;
  cache: string[] = [];

  now() {
    return (this.view ?? window).performance.now();
  }

  sync(settings: Settings) {
    const previous = this.settings;
    this.settings = settings;
    if (!previous || previous.count !== settings.count) {
      this.states = settings.angles.map(() => ({
        turn: { x: 0, v: 0 },
        rise: { x: 0, v: 0 },
        dim: { x: 0, v: 0 },
        shown: 0,
        top: 0,
        order: 0,
      }));
      if (this.active !== null && this.active >= settings.count) this.active = null;
      if (this.dealt || settings.reduced) {
        this.states.forEach((state, index) => {
          state.turn.x = this.targetTurn(index);
        });
      }
    }
    if (settings.reduced && !this.dealt) this.dealt = true;
    this.cache = [];
    if (settings.reduced) this.snap();
    this.render();
    this.wake();
  }

  deal() {
    if (this.dealStart >= 0 || this.dealt) return;
    this.dealStart = this.now();
    this.wake();
  }

  front() {
    const count = this.settings?.count ?? 0;
    const middle = (count - 1) / 2;
    let best = 0;
    let height = -Infinity;
    for (let index = 0; index < count; index += 1) {
      const value = Math.round(count - Math.abs(index - middle));
      if (value >= height) {
        height = value;
        best = index;
      }
    }
    return best;
  }

  holding(index: number, now: number) {
    if (this.dealt) return false;
    if (this.dealStart < 0) return true;
    const settings = this.settings!;
    const middle = (settings.count - 1) / 2;
    return now - this.dealStart < (DEAL_HOLD + settings.stagger * Math.abs(index - middle)) * 1000;
  }

  targetTurn(index: number, now = this.now()) {
    const settings = this.settings!;
    if (this.holding(index, now)) return 0;
    let shift = 0;
    const active = this.active;
    if (active !== null && active !== index && settings.interactive) {
      const gap = index - active;
      const reach = Math.abs(gap);
      if (reach <= settings.pushReach) {
        shift = Math.sign(gap) * settings.push * (settings.pushReach + 1 - reach);
      }
    }
    return settings.angles[index] + shift;
  }

  setActive(index: number | null) {
    const settings = this.settings;
    if (!settings) return;
    this.view?.clearTimeout(this.leaveTimer);
    this.leaveTimer = 0;
    const next = settings.interactive ? index : null;
    if (next === this.active) return;
    this.active = next;
    if (next !== null && this.states[next].shown < 0.04) {
      this.counter += 1;
      this.states[next].order = this.counter;
    }
    if (settings.reduced) this.snap();
    this.wake();
  }

  release() {
    if (this.active === null || this.leaveTimer || !this.view) return;
    this.leaveTimer = this.view.setTimeout(() => {
      this.leaveTimer = 0;
      if (this.focused === null) this.setActive(null);
    }, LEAVE_DELAY);
  }

  pick(clientX: number, clientY: number, rect: DOMRect) {
    const settings = this.settings;
    if (!settings || settings.count === 0) return null;
    const x = (clientX - rect.left) / settings.scale - settings.pivotX;
    const y = (clientY - rect.top) / settings.scale - settings.pivotY;
    const distance = Math.hypot(x, y);
    const inner = settings.orbit - settings.cardHeight - 6;
    const outer = settings.orbit + settings.lift * 1.1 + 10;
    if (distance < inner || distance > outer) return null;
    const angle = Math.atan2(x, -y) / DEG;
    const shown = (index: number) =>
      this.dealt || settings.reduced ? this.states[index]?.turn.x ?? settings.angles[index] : settings.angles[index];
    let best = 0;
    let gap = Infinity;
    for (let index = 0; index < settings.count; index += 1) {
      const delta = Math.abs(angle - shown(index));
      if (delta < gap) {
        gap = delta;
        best = index;
      }
    }
    const halfWidth = Math.atan(settings.cardWidth / 2 / Math.max(distance, 1)) / DEG;
    if (gap > halfWidth + 1.5) return null;
    const current = this.active;
    if (current !== null && current !== best) {
      const held = Math.abs(angle - shown(current));
      const margin = Math.min(Math.max(settings.step * 0.15, 0.8), 2.5);
      if (held <= halfWidth + 1.5 && held - gap < margin) return current;
    }
    return best;
  }

  snap() {
    const settings = this.settings;
    if (!settings) return;
    this.states.forEach((state, index) => {
      state.turn.x = this.targetTurn(index);
      state.turn.v = 0;
      state.rise.x = this.active === index ? 1 : 0;
      state.top = state.rise.x;
      state.rise.v = 0;
      state.dim.x = this.dimTarget(index);
      state.dim.v = 0;
    });
  }

  dimTarget(index: number) {
    return this.active === null || this.active === index ? 0 : 1;
  }

  wake() {
    if (this.frame || !this.view) return;
    this.last = this.now();
    this.frame = this.view.requestAnimationFrame(this.tick);
  }

  stop() {
    if (this.frame && this.view) this.view.cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.view?.clearTimeout(this.leaveTimer);
    this.leaveTimer = 0;
  }

  tick = (time: number) => {
    this.frame = 0;
    const settings = this.settings;
    if (!settings) return;
    const now = Math.max(time, this.last);
    const dt = Math.min(0.064, (now - this.last) / 1000);
    this.last = now;
    let busy = false;
    if (settings.reduced) {
      this.snap();
    } else if (this.dealStart >= 0 || this.dealt) {
      busy = this.integrate(dt) || busy;
    }
    if (this.dealStart >= 0 && !this.dealt) {
      const elapsed = (now - this.dealStart) / 1000;
      if (elapsed >= DEAL_TIME + DEAL_HOLD + (settings.stagger * settings.count) / 2) this.dealt = true;
      else busy = true;
    }
    this.render(now);
    if (busy) this.frame = (this.view ?? window).requestAnimationFrame(this.tick);
  };

  integrate(dt: number) {
    const settings = this.settings!;
    const mass = Math.max(0.05, settings.mass);
    const k = Math.max(1, settings.stiffness);
    const c = Math.max(0, settings.damping);
    let moving = false;
    const advance = (spring: Spring, goal: number, scale: number) => {
      let remaining = dt;
      while (remaining > 0) {
        const h = Math.min(remaining, 1 / 240);
        const accel = (-k * (spring.x - goal) - c * spring.v) / mass;
        spring.v += accel * h;
        spring.x += spring.v * h;
        remaining -= h;
      }
      if (Math.abs(spring.x - goal) * scale < 0.002 && Math.abs(spring.v) * scale < 0.01) {
        spring.x = goal;
        spring.v = 0;
      } else {
        moving = true;
      }
    };
    const fade = Math.exp(-dt / 0.045);
    this.states.forEach((state, index) => {
      advance(state.turn, this.targetTurn(index, this.last), 4);
      advance(state.rise, this.active === index ? 1 : 0, Math.max(settings.lift, 40));
      advance(state.dim, this.dimTarget(index), 100);
      const reach = smooth(0.45, 0.75, state.rise.x);
      if (this.active === index) {
        state.top = reach;
      } else {
        const decayed = this.active === null ? state.top : state.top * fade;
        state.top = Math.min(reach, decayed);
      }
      if (state.top > 0.001) moving = moving || this.active !== index;
    });
    return moving;
  }

  render(now = this.now()) {
    const settings = this.settings;
    if (!settings) return;
    const ranked = this.states
      .map((state, index) => ({ index, order: state.order }))
      .sort((a, b) => a.order - b.order);
    const layer: number[] = [];
    ranked.forEach((entry, position) => {
      layer[entry.index] = position + 1;
    });
    this.states.forEach((state, index) => {
      const base = this.bases[index];
      const top = this.tops[index];
      const face = this.faces[index];
      const topFace = this.topFaces[index];
      if (!base || !face) return;
      let entry = 1;
      let grow = 1;
      if (!this.dealt) {
        if (this.dealStart < 0) {
          entry = 0;
          grow = 0.94;
        } else {
          const elapsed = (now - this.dealStart) / 1000;
          const cover = entryCurve(clamp(elapsed / 0.22, 0, 1));
          const target = Math.abs(settings.angles[index]);
          const swing = target > 0.01 ? Math.abs(state.turn.x) / target : (cover - 0.85) / 0.15;
          entry = index === this.front() ? cover : clamp(swing / 0.15, 0, 1);
          grow = 0.94 + 0.06 * entryCurve(clamp(elapsed / 0.55, 0, 1));
        }
      }
      const rise = clamp(state.rise.x, -0.2, 1.2);
      const turn = state.turn.x;
      const lift = rise * settings.lift;
      const scale = grow * (1 + (settings.raiseScale - 1) * clamp(rise, 0, 1));
      const rest = clamp(state.dim.x, 0, 1);
      const alpha = clamp(entry * (1 - rest * (1 - clamp(settings.restOpacity, 0, 1))), 0, 1);
      const gray = rest * clamp(settings.restGrayscale, 0, 1);
      const dark = rest * clamp(settings.restDim, 0, 1);
      const filter = gray > 0.002 || dark > 0.002 ? `grayscale(${gray.toFixed(3)}) brightness(${(1 - dark).toFixed(3)})` : "";
      const raised = settings.reduced ? (this.active === index ? 1 : 0) : state.top;
      const transform = `rotate(${turn.toFixed(3)}deg) translateY(${(-lift).toFixed(2)}px)`;
      const faceTransform = `scale(${scale.toFixed(4)})`;
      const topAlpha = clamp(alpha * raised, 0, 1);
      state.shown = topAlpha;
      const key = `${transform}|${faceTransform}|${alpha.toFixed(3)}|${topAlpha.toFixed(3)}|${layer[index]}|${this.focused === index}|${filter}`;
      if (this.cache[index] === key) return;
      this.cache[index] = key;
      base.style.transform = transform;
      face.style.transform = faceTransform;
      face.style.opacity = alpha.toFixed(3);
      face.style.filter = filter;
      if (top && topFace) {
        top.style.transform = transform;
        top.style.zIndex = String(layer[index]);
        top.style.visibility = topAlpha < 0.002 ? "hidden" : "visible";
        topFace.style.transform = faceTransform;
        topFace.style.opacity = topAlpha.toFixed(3);
        topFace.style.filter = filter;
        topFace.dataset.focus = this.focused === index ? "true" : "false";
      }
    });
  }

  destroy() {
    this.stop();
    this.bases = [];
    this.tops = [];
    this.faces = [];
    this.topFaces = [];
  }
}

const CardSpread = ({
  cards = DEFAULT_CARDS,
  cardWidth = 168,
  cardHeight = 252,
  cardRadius = 14,
  radius = 440,
  arc = 88,
  cardColor,
  cardPadding = 4,
  borderColor = "transparent",
  shadow = 0.28,
  lift = 26,
  raiseScale = 1.04,
  push = 3.6,
  pushReach = 3,
  restOpacity = 1,
  restGrayscale = 0,
  restDim = 0,
  stiffness = 170,
  damping = 25,
  mass = 1,
  stagger = 0.06,
  fit = true,
  maxScale = 1,
  interactive = true,
  theme = "auto",
  onCardClick,
  ariaLabel = "Card spread",
  className,
  style,
}: CardSpreadProps) => {
  const shell = useRef<HTMLDivElement | null>(null);
  const rig = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SpreadEngine | null>(null);
  const getEngine = () => {
    if (!engineRef.current) engineRef.current = new SpreadEngine();
    return engineRef.current;
  };
  const [measured, setMeasured] = useState(1);
  const [surface, setSurface] = useState<Surface | null>(null);
  const reduced = useSyncExternalStore(subscribeToMotion, readMotion, () => false);

  const deck = cards.length > 0 ? cards : DEFAULT_CARDS;
  const count = deck.length;
  const span = clamp(arc, 0, 340);
  const step = count > 1 ? span / (count - 1) : 0;
  const orbit = Math.max(radius, cardHeight);
  const reachLift = Math.max(lift, 0) * Math.max(1, raiseScale) + cardHeight * Math.max(0, raiseScale - 1);
  const frame = measure(span, orbit, cardWidth, cardHeight, reachLift);
  const scale = fit ? measured : maxScale;
  const middle = (count - 1) / 2;
  const padding = clamp(cardPadding, 0, Math.min(cardWidth, cardHeight) / 4);
  const innerRadius = Math.max(0, cardRadius - padding);
  const angles = deck.map((_, index) => -span / 2 + step * index);

  const scheme: Scheme = surface?.scheme ?? (theme === "dark" ? "dark" : "light");
  const page =
    surface?.page ??
    (theme === "auto" ? `light-dark(${PALETTES.light.page}, ${PALETTES.dark.page})` : PALETTES[scheme].page);
  const ink = surface?.ink ?? (theme === "auto" ? "currentColor" : PALETTES[scheme].ink);
  const paper = cardColor ?? `color-mix(in oklab, ${page}, ${ink} ${scheme === "dark" ? 10 : 4}%)`;
  const restShadow = shadowFor(scheme, shadow, false);
  const raisedShadow = shadowFor(scheme, shadow, true);
  const border = borderColor && borderColor !== "transparent" ? `inset 0 0 0 1px ${borderColor}` : "";

  const settings: Settings = {
    count,
    angles,
    step,
    orbit,
    cardWidth,
    cardHeight,
    lift: Math.max(lift, 0),
    raiseScale: Math.max(0.5, raiseScale),
    push,
    pushReach: Math.max(0, Math.round(pushReach)),
    restOpacity,
    restGrayscale,
    restDim,
    stiffness,
    damping,
    mass,
    stagger: Math.max(0, stagger),
    pivotX: frame.pivotX,
    pivotY: frame.pivotY,
    scale,
    interactive,
    reduced,
  };

  const previousDeck = useRef(deck);
  useIsoLayoutEffect(() => {
    const engine = getEngine();
    // Keep each book's current angle as it moves to a new slot in the fan.
    const previous = previousDeck.current;
    if (engine.dealt && !reduced && previous.length === count && deck.some((card,i)=>card.id !== previous[i].id)) {
      const turns = engine.states.map(state => state.turn.x);
      deck.forEach((card,i) => {
        const from = previous.findIndex(old=>old.id === card.id);
        engine.states[i].turn.x = from < 0 ? angles[i] * 0.65 : turns[from];
      });
    }
    previousDeck.current = deck;
    engine.view = shell.current?.ownerDocument.defaultView ?? window;
    engine.sync(settings);
  });

  useEffect(() => () => engineRef.current?.destroy(), []);

  const sources = deck.map((card) => card.src).join("\n");
  useEffect(() => {
    const node = shell.current;
    const view = node?.ownerDocument.defaultView ?? window;
    let cancelled = false;
    let loading = false;
    let ready = false;
    let seen = false;
    let timer = 0;
    const start = () => {
      if (!cancelled && ready && seen) getEngine().deal();
    };
    const finish = () => {
      ready = true;
      start();
    };
    const load = () => {
      if (loading) return;
      loading = true;
      timer = view.setTimeout(finish, 1200);
      Promise.all(
        sources
          .split("\n")
          .filter(Boolean)
          .map(
            (src) =>
              new Promise<void>((resolve) => {
                const image = new view.Image();
                image.decoding = "async";
                image.onload = () => {
                  if (image.decode) image.decode().then(() => resolve(), () => resolve());
                  else resolve();
                };
                image.onerror = () => resolve();
                image.src = src;
              }),
          ),
      ).then(finish);
    };
    if (!node || typeof view.IntersectionObserver !== "function") {
      seen = true;
      load();
      return () => {
        cancelled = true;
        view.clearTimeout(timer);
      };
    }
    const near = new view.IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          near.disconnect();
          load();
        }
      },
      { rootMargin: "240px" },
    );
    const visible = new view.IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          visible.disconnect();
          seen = true;
          load();
          start();
        }
      },
      { threshold: 0.2 },
    );
    near.observe(node);
    visible.observe(node);
    return () => {
      cancelled = true;
      near.disconnect();
      visible.disconnect();
      view.clearTimeout(timer);
    };
  }, [sources]);

  useEffect(() => {
    const node = shell.current;
    if (!node || !fit) return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box || box.width === 0 || box.height === 0) return;
      const next = Math.min(maxScale, box.width / frame.width, box.height / frame.height);
      setMeasured(Number.isFinite(next) && next > 0 ? next : maxScale);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [fit, maxScale, frame.width, frame.height]);

  useIsoLayoutEffect(() => {
    const root = shell.current;
    if (!root) return;
    const view = root.ownerDocument.defaultView ?? window;
    let timer = 0;
    const read = () => {
      const next = readSurface(root, theme);
      setSurface((current) =>
        current &&
        current.scheme === next.scheme &&
        current.page === next.page &&
        current.ink === next.ink
          ? current
          : next,
      );
    };
    const reread = () => {
      read();
      view.clearTimeout(timer);
      timer = view.setTimeout(read, 360);
    };
    read();
    const observer = new MutationObserver(reread);
    const options = { attributes: true, attributeFilter: ["class", "style", "data-theme"] };
    observer.observe(root.ownerDocument.documentElement, options);
    if (root.ownerDocument.body) observer.observe(root.ownerDocument.body, options);
    const media = view.matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener("change", reread);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", reread);
      view.clearTimeout(timer);
    };
  }, [theme]);

  const pointAt = (event: ReactPointerEvent<HTMLDivElement>) => {
    const node = rig.current;
    if (!node || !interactive) return null;
    return getEngine().pick(event.clientX, event.clientY, node.getBoundingClientRect());
  };

  const track = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (event.pointerType === "touch" && event.buttons === 0) return;
    const hit = pointAt(event);
    const engine = getEngine();
    if (hit === null) {
      if (event.pointerType !== "touch") engine.release();
    } else {
      engine.setActive(hit);
    }
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const hit = pointAt(event);
    const engine = getEngine();
    if (hit === null) {
      if (event.pointerType === "touch") engine.setActive(null);
    } else {
      engine.setActive(hit);
    }
  };

  const onPointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch") getEngine().release();
  };

  const onClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!interactive || !onCardClick) return;
    const node = rig.current;
    if (!node) return;
    const hit = getEngine().pick(event.clientX, event.clientY, node.getBoundingClientRect());
    if (hit !== null) onCardClick(deck[hit], hit);
  };

  const focusCard = (index: number) => {
    const engine = getEngine();
    const target = engine.bases[clamp(index, 0, count - 1)];
    target?.focus({ preventScroll: true });
  };

  const onCardFocus = (index: number) => {
    const engine = getEngine();
    engine.bases.forEach((node, position) => {
      if (node) node.tabIndex = position === index ? 0 : -1;
    });
    const node = engine.bases[index];
    engine.focused = node && node.matches(":focus-visible") ? index : null;
    engine.setActive(index);
    engine.cache = [];
    engine.render();
  };

  const onCardBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
    const engine = getEngine();
    const next = event.relatedTarget as Node | null;
    engine.focused = null;
    engine.cache = [];
    if (!next || !shell.current?.contains(next)) engine.release();
    engine.render();
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>, index: number) => {
    if (!interactive) return;
    const keys: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: count - 1,
    };
    if (event.key in keys) {
      event.preventDefault();
      focusCard(keys[event.key]);
    } else if ((event.key === "Enter" || event.key === " ") && onCardClick) {
      event.preventDefault();
      onCardClick(deck[index], index);
    } else if (event.key === "Escape") {
      getEngine().setActive(null);
    }
  };

  const cardBox = (index: number): CSSProperties => ({
    left: frame.pivotX - cardWidth / 2,
    top: frame.pivotY - orbit,
    width: cardWidth,
    height: cardHeight,
    transformOrigin: `50% ${orbit}px`,
    transform: `rotate(${(reduced ? angles[index] : 0).toFixed(3)}deg)`,
  });

  const faceStyle = (raised: boolean): CSSProperties => ({
    borderRadius: cardRadius,
    background: paper,
    padding,
    boxShadow: [raised ? raisedShadow : restShadow, border].filter((part) => part && part !== "none").join(", ") || "none",
  });

  const renderFace = (card: CardSpreadCard, index: number, raised: boolean) => (
    <div
      ref={(node) => {
        const engine = getEngine();
        if (raised) engine.topFaces[index] = node;
        else engine.faces[index] = node;
      }}
      className={raised ? "card-spread-face card-spread-face-top" : "card-spread-face"}
      style={{
        ...faceStyle(raised),
        opacity: raised || !reduced ? 0 : 1,
        outlineColor: raised ? ink : undefined,
      }}
    >
      <div
        className="card-spread-photo"
        style={{ borderRadius: innerRadius, background: `color-mix(in oklab, ${paper}, ${ink} 6%)` }}
      >
        <img
          src={card.src}
          alt={raised ? "" : (card.alt ?? "")}
          draggable={false}
          decoding="async"
          className="card-spread-image"
        />
      </div>
    </div>
  );

  return (
    <div
      ref={shell}
      role="group"
      aria-roledescription="card spread"
      aria-label={ariaLabel}
      className={join("card-spread", interactive && onCardClick && "card-spread-clickable", className)}
      style={style}
      onPointerMove={track}
      onPointerDown={onPointerDown}
      onPointerLeave={onPointerLeave}
      onClick={onClick}
    >
      <div
        ref={rig}
        className="card-spread-rig"
        style={{
          width: frame.width,
          height: frame.height,
          transform: `scale(${scale})`,
        }}
      >
        {deck.map((card, index) => (
          <div
            key={card.id ?? `${card.src}-${index}`}
            ref={(node) => {
              getEngine().bases[index] = node;
            }}
            role={onCardClick ? "button" : "img"}
            aria-label={card.alt ?? `Card ${index + 1}`}
            tabIndex={interactive ? (index === Math.round(middle) ? 0 : -1) : undefined}
            onFocus={() => onCardFocus(index)}
            onBlur={onCardBlur}
            onKeyDown={(event) => onKeyDown(event, index)}
            className="card-spread-card"
            style={{ ...cardBox(index), zIndex: Math.round(count - Math.abs(index - middle)) }}
          >
            {renderFace(card, index, false)}
          </div>
        ))}
        <div className="card-spread-raised" style={{ zIndex: count + 2 }} aria-hidden="true">
          {deck.map((card, index) => (
            <div
              key={card.id ?? `${card.src}-${index}`}
              ref={(node) => {
                getEngine().tops[index] = node;
              }}
              className="card-spread-card card-spread-card-top"
              style={{ ...cardBox(index), visibility: "hidden" }}
            >
              {renderFace(card, index, true)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export { CardSpread };
export default CardSpread;
