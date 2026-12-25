"use client";

import {
  isValidElement,
  useEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type ElementType,
  type HTMLAttributes,
  type RefAttributes,
  type ReactNode,
} from "react";
import { animate, type AnimationOptions, type ValueAnimationTransition } from "motion/react";
import "./3d-letter-swap.css";

export interface ThreeDLetterSwapProps extends Omit<ComponentPropsWithoutRef<"div">, "children" | "onAnimationStart"> {
  children: ReactNode;
  as?: ElementType;
  flipDirection?: "top" | "bottom";
  frontFaceClassName?: string;
  backFaceClassName?: string;
  staggerInterval?: number;
  staggerOrigin?: "first" | "last" | "center" | number | "random";
  animation?: ValueAnimationTransition | AnimationOptions;
  playOnScroll?: boolean;
  scrollThreshold?: number;
  blur?: boolean;
  blurAmount?: number;
  duration?: number;
  onAnimationStart?: () => void;
  onAnimationComplete?: () => void;
  respectReducedMotion?: boolean;
  theme?: "auto" | "dark" | "light";
  fontSize?: number | string;
  fontWeight?: number;
  letterSpacing?: string;
  lineHeight?: number;
  align?: "left" | "center" | "right";
  backColor?: string;
  shading?: number;
  perspective?: number;
}

const textOf = (content: ReactNode): string => {
  if (typeof content === "string" || typeof content === "number") return String(content);
  if (Array.isArray(content)) return content.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(content)) return content.type === "br" ? "\n" : textOf(content.props.children);
  return "";
};

const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
const split = (word: string) => segmenter ? Array.from(segmenter.segment(word), ({ segment }) => segment) : Array.from(word);

const isDark = (root: HTMLElement, theme: "auto" | "dark" | "light") => {
  if (theme !== "auto") return theme === "dark";
  const ctx = root.ownerDocument.createElement("canvas").getContext("2d");
  if (!ctx) return false;
  ctx.fillStyle = getComputedStyle(root).color;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 127.5;
};

export const ThreeDLetterSwap = ({
  children,
  as = "p",
  className,
  style,
  frontFaceClassName,
  backFaceClassName,
  staggerInterval = 0.05,
  staggerOrigin = "first",
  animation,
  flipDirection = "top",
  playOnScroll = false,
  scrollThreshold = 0.1,
  blur = false,
  blurAmount = 4,
  duration,
  onAnimationStart,
  onAnimationComplete,
  respectReducedMotion = true,
  theme = "auto",
  fontSize,
  fontWeight,
  letterSpacing,
  lineHeight,
  align,
  color,
  backColor,
  shading = 0.24,
  perspective = 1000,
  ...props
}: ThreeDLetterSwapProps) => {
  const Tag = as as ElementType<HTMLAttributes<HTMLElement> & RefAttributes<HTMLElement>>;
  const rootRef = useRef<HTMLElement>(null);
  const options = { animation, blur, blurAmount, duration, staggerInterval, staggerOrigin, shading, theme, onAnimationStart, onAnimationComplete };
  const latest = useRef(options);
  const text = textOf(children);
  const sign = flipDirection === "top" ? 1 : -1;

  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const glyphs = Array.from(root.querySelectorAll<HTMLElement>("[data-swap-glyph]"), (node) => ({
      front: node.children[0] as HTMLElement,
      back: node.children[1] as HTMLElement,
    }));
    const threshold = Math.max(0, Math.min(1, scrollThreshold));
    let visible = true;
    let played = false;
    let controls: ReturnType<typeof animate>[] = [];

    const reset = () => {
      for (const control of controls) control.stop();
      controls = [];
      for (const { front, back } of glyphs) {
        front.style.transform = "";
        back.style.transform = "";
        front.style.opacity = "";
        front.style.filter = "";
        back.style.visibility = "hidden";
        back.style.opacity = "";
        back.style.filter = "";
        back.style.removeProperty("--swap-ink");
      }
    };

    const play = () => {
      if (!visible || controls.length || !glyphs.length) return;
      const s = latest.current;
      const reduced = respectReducedMotion && motion.matches;
      const dark = isDark(root, s.theme);
      const depth = Math.max(0, Math.min(1, s.shading)) * (dark ? 1 : 0.85);
      const origin = s.staggerOrigin;
      const start = origin === "last" ? glyphs.length - 1 : origin === "center" ? Math.floor(glyphs.length / 2) : typeof origin === "number" ? origin : 0;
      const transition = s.animation ?? (s.duration === undefined
        ? { type: "spring" as const, damping: 30, stiffness: 300 }
        : { type: "spring" as const, bounce: 0.09 });
      const inks = glyphs.map(({ front, back }) => [getComputedStyle(front).color, getComputedStyle(back).color, `${front.offsetHeight / 2}px`]);
      let remaining = glyphs.length;
      s.onAnimationStart?.();
      controls = glyphs.map(({ front, back }, i) => {
        const index = origin === "random" ? Math.random() * glyphs.length : Math.abs(i - start);
        const [from, to, radius] = inks[i];
        return animate(0, 1, {
          ...transition,
          ...(s.duration !== undefined ? { duration: Math.max(0.01, s.duration) } : {}),
          ...(reduced ? { type: "tween", duration: 0.42 } : {}),
          delay: reduced ? 0 : Math.max(0, index * s.staggerInterval),
          onUpdate: (value: number) => {
            const t = Math.max(0, Math.min(1, value));
            const arc = Math.sin(t * Math.PI);
            if (reduced) {
              front.style.opacity = String(1 - 0.3 * arc);
              return;
            }
            const angle = sign * value * 90;
            front.style.transform = `translateZ(-${radius}) rotateX(${angle}deg) translateZ(${radius})`;
            back.style.transform = `translateZ(-${radius}) rotateX(${angle - sign * 90}deg) translateZ(${radius})`;
            back.style.visibility = "visible";
            front.style.opacity = String((1 - depth * t) * Math.min(1, (1 - t) * 3));
            back.style.opacity = String((1 - depth * (1 - t)) * Math.min(1, t * 3));
            if (from !== to) {
              const mix = Math.min(1, (1 - t) * 4);
              back.style.setProperty("--swap-ink", `color-mix(in oklab, ${to} ${mix * 100}%, ${from})`);
            }
            if (s.blur) {
              const spread = Math.max(0, s.blurAmount) * arc;
              front.style.filter = `blur(${spread * t}px)`;
              back.style.filter = `blur(${spread * (1 - t)}px)`;
            }
          },
          onComplete: () => {
            if (--remaining === 0) {
              reset();
              latest.current.onAnimationComplete?.();
            }
          },
        } as ValueAnimationTransition<number>);
      });
    };

    const enter = (event: PointerEvent) => {
      if (!playOnScroll && event.pointerType !== "touch") play();
    };
    const tap = (event: PointerEvent) => {
      if (!playOnScroll && event.pointerType === "touch") play();
    };
    const focus = () => {
      if (!playOnScroll && root.matches(":focus-visible")) play();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      for (const control of controls) {
        if (visible) control.play();
        else control.pause();
      }
      if (visible && playOnScroll && !played && entry.intersectionRatio >= threshold) {
        played = true;
        play();
      }
    }, { threshold: [0, threshold] });
    observer.observe(root);
    root.addEventListener("pointerenter", enter);
    root.addEventListener("pointerdown", tap);
    root.addEventListener("focus", focus);
    motion.addEventListener("change", reset);
    return () => {
      observer.disconnect();
      root.removeEventListener("pointerenter", enter);
      root.removeEventListener("pointerdown", tap);
      root.removeEventListener("focus", focus);
      motion.removeEventListener("change", reset);
      reset();
    };
  }, [text, Tag, sign, respectReducedMotion, playOnScroll, scrollThreshold]);

  return (
    <Tag
      {...props}
      ref={rootRef}
      className={["letter-3d-swap-container", className].filter(Boolean).join(" ")}
      style={{ fontSize, fontWeight, letterSpacing, lineHeight, textAlign: align, color, ...style }}
    >
      <span className="letter-3d-swap-sr">{text}</span>
      <span aria-hidden="true">
        {text.split(/(\s+)/u).map((word, i) => /\s/u.test(word) ? word : (
          <span key={i} style={{ display: "inline-block" }}>
            {split(word).map((char, j) => (
              <span key={j} style={{ display: "inline-block", perspective: Math.max(1, perspective) }}>
                <span data-swap-glyph="" style={{ display: "inline-block", position: "relative" }}>
                  <span
                    className={["letter-3d-swap-front-face", frontFaceClassName].filter(Boolean).join(" ")}
                    style={{ backfaceVisibility: "hidden" }}
                  >
                    {char}
                  </span>
                  <span
                    className={["letter-3d-swap-back-face", backFaceClassName].filter(Boolean).join(" ")}
                    style={{
                      visibility: "hidden",
                      backfaceVisibility: "hidden",
                      color: backColor,
                    }}
                  >
                    <span style={{ color: "var(--swap-ink, inherit)" }}>{char}</span>
                  </span>
                </span>
              </span>
            ))}
          </span>
        ))}
      </span>
    </Tag>
  );
};

export default ThreeDLetterSwap;
