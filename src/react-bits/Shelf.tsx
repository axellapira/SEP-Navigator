"use client";

import {
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type Transition,
} from "motion/react";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SERIF =
  '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif';

const PERSPECTIVE = 2200;
const PULL = 20;
const CLEARANCE = 20;
const GAP = 3;
const SIDE = 24;
const HEADROOM = 56;
const PLANK_TOP = 6;
const PLANK_FRONT = 18;

const em = (px: number) => `${px / 10}em`;


type Book = {
  id: string;
  title: string;
  author: string;
  publisher: string;
  year: number;
  work: string;
  height: number;
  thickness: number;
  width: number;
  cloth: string;
  spine: ReactNode;
  cover: ReactNode;
};

import { data, visit } from "../store";
const bindings = [
  ["#24465a", "#f0b458"],
  ["#8e352c", "#ffe3a2"],
  ["#dec392", "#383624"],
  ["#344936", "#f4ce93"],
  ["#df8745", "#3f2418"],
  ["#322e47", "#e4b4a5"],
  ["#976053", "#f9e9c4"],
];
function bind(i: number): Book {
  const n = data.nodes[i],
    [cloth, ink] = bindings[i % bindings.length];
  const height = 302 + (i % 5) * 12,
    thickness = 37 + (i % 4) * 4,
    width = 216;
  const title = n.name.length > 42 ? n.name.slice(0, 40) + "…" : n.name;
  const lines: string[] = [];
  for (const w of title.split(" ")) {
    if (!lines.length || lines.at(-1)!.length + w.length >= 16) lines.push(w);
    else lines[lines.length - 1] += " " + w;
  }
  return {
    id: n.id,
    title: n.name,
    author: n.author,
    publisher: n.topic,
    year: 2021,
    work: n.words,
    height,
    thickness,
    width,
    cloth,
    spine: (
      <g fill={ink}>
        <path
          stroke={ink}
          d={
            "M0 16h" +
            thickness +
            "M0 21h" +
            thickness +
            "M0 " +
            (height - 24) +
            "h" +
            thickness
          }
        />
        <text
          transform={"translate(" + (thickness / 2 - 6) + ",32) rotate(90)"}
          fontSize={Math.min(22, (height - 72) / (title.length * 0.52))}
          fontFamily={SERIF}
        >
          {title}
        </text>
        <circle cx={thickness / 2} cy={height - 12} r="3" />
      </g>
    ),
    cover: (
      <g fill={ink} textAnchor="middle">
        <text x="111" y="25" fontSize="10" letterSpacing="3">
          SEP • 2021
        </text>
        <g transform="translate(111 111)" stroke={ink} fill="none">
          {Array.from({ length: 19 }, (_, j) => (
            <ellipse
              key={j}
              rx={28 + (i % 19)}
              ry={65 - j * 0.6}
              transform={"rotate(" + j * (8 + (i % 12)) + ")"}
            />
          ))}
        </g>
        {lines.map((line, k) => (
          <text
            key={k}
            x="111"
            y={203 + k * 20}
            fontSize={Math.min(21, 315 / line.length)}
            fontFamily={SERIF}
          >
            {line}
          </text>
        ))}
        <text x="111" y={height - 18} fontSize="10">
          {n.author.slice(0, 32)}
        </text>
      </g>
    ),
  };
}
const MAGNIFY = PERSPECTIVE / (PERSPECTIVE - PULL);
const pullDepth = (book: Book) => (book.width - book.thickness) / 2 + PULL;
const openSpread = (book: Book) =>
  MAGNIFY * book.width - book.thickness + CLEARANCE * 2;

const rowWidth = (row: Book[]) =>
  row.reduce((sum, book) => sum + book.thickness, 0) + GAP * (row.length - 1);

const shelfWidth = (rows: Book[][]) =>
  Math.max(
    ...rows.map((row) => rowWidth(row) + Math.max(...row.map(openSpread))),
  ) +
  SIDE * 2;

function BookSlot({
  book,
  index,
  shift,
  open,
  raised,
  entered,
  reduce,
  focusable,
  onToggle,
  onKeyDown,
  setRef,
}: {
  book: Book;
  index: number;
  shift: number;
  open: boolean;
  raised: boolean;
  entered: boolean;
  reduce: boolean;
  focusable: boolean;
  onToggle: () => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
  setRef: (node: HTMLButtonElement | null) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const rotateY = useMotionValue(0);
  const spineShade = useTransform(rotateY, [0, -90], [0, 0.55]);
  const coverShade = useTransform(rotateY, [-90, 0], [0, 0.6]);
  const depth = pullDepth(book);
  const lift = book.height / 2 - (book.height / 2 + 3) / MAGNIFY;
  const coverShadow = MAGNIFY * book.width + 4;

  const turn: Transition = reduce
    ? { duration: 0 }
    : open
      ? {
          z: { duration: 0.55, ease: EASE },
          rotateY: { duration: 0.9, delay: 0.1, ease: EASE },
          y: { duration: 0.6, ease: EASE },
        }
      : {
          rotateY: { duration: 0.7, ease: EASE },
          z: { duration: 0.55, delay: 0.22, ease: EASE },
          y: { duration: 0.45, ease: EASE },
        };

  const ring =
    "group-focus-visible:outline group-focus-visible:outline-2 group-focus-visible:outline-offset-[3px] group-focus-visible:outline-neutral-950 dark:group-focus-visible:outline-white";

  return (
    <motion.li
      className="relative shrink-0"
      style={{
        width: em(book.thickness),
        height: em(book.height),
        zIndex: open ? 3 : raised ? 2 : 1,
      }}
      initial={{ opacity: 0, y: "1.6em", x: "0em" }}
      animate={{
        x: em(shift),
        opacity: entered ? 1 : 0,
        y: entered ? "0em" : "1.6em",
      }}
      transition={{
        x: reduce ? { duration: 0 } : { duration: 0.8, ease: EASE },
        opacity: {
          duration: reduce ? 0 : 0.5,
          delay: reduce ? 0 : index * 0.04,
        },
        y: {
          duration: reduce ? 0 : 0.7,
          delay: reduce ? 0 : index * 0.04,
          ease: EASE,
        },
      }}
    >
      <motion.span
        aria-hidden
        className="pointer-events-none absolute -bottom-[0.35em] -left-[0.2em] -right-[0.2em] block h-[0.7em] rounded-[50%] bg-neutral-950/25 blur-[0.18em] dark:bg-black/70"
        initial={false}
        animate={{ opacity: open ? 0 : 1 }}
        transition={{ duration: reduce ? 0 : 0.3 }}
      />
      <motion.span
        aria-hidden
        className="pointer-events-none absolute -bottom-[0.65em] block h-[0.8em] rounded-[50%] bg-neutral-950/25 blur-[0.25em] dark:bg-black/70"
        style={{
          width: em(coverShadow),
          left: `calc(50% - ${em(coverShadow / 2)})`,
        }}
        initial={false}
        animate={{ opacity: open ? 1 : 0 }}
        transition={
          reduce
            ? { duration: 0 }
            : { duration: 0.4, delay: open ? 0.45 : 0, ease: EASE }
        }
      />
      <button
        ref={setRef}
        type="button"
        tabIndex={focusable ? 0 : -1}
        aria-pressed={open}
        aria-label={`${book.title} by ${book.author}`}
        onClick={onToggle}
        onKeyDown={onKeyDown}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setHovered(true);
        }}
        onPointerLeave={() => setHovered(false)}
        className="group absolute inset-0 block cursor-pointer focus-visible:outline-none"
        style={{ perspective: em(PERSPECTIVE) }}
      >
        <motion.span
          className="absolute inset-0 block"
          style={{
            rotateY,
            transformStyle: "preserve-3d",
            transformOrigin: `50% 50% ${em(-book.width / 2)}`,
          }}
          initial={false}
          animate={{
            rotateY: open ? -90 : 0,
            z: open ? em(depth) : "0em",
            y: open ? em(-lift) : hovered ? "-0.7em" : "0em",
          }}
          transition={turn}
        >
          <span
            className={`absolute inset-0 block [backface-visibility:hidden] ${open ? "" : ring}`}
            style={{ backgroundColor: book.cloth }}
          >
            <svg
              viewBox={`0 0 ${book.thickness} ${book.height}`}
              className="absolute inset-0 block h-full w-full"
              aria-hidden
            >
              <rect
                width={book.thickness}
                height={3}
                fill="#000"
                opacity={0.14}
              />
              <rect
                y={book.height - 3}
                width={book.thickness}
                height={3}
                fill="#000"
                opacity={0.14}
              />
              {book.spine}
            </svg>
            <span
              className="absolute inset-0 block"
              style={{
                backgroundImage:
                  "linear-gradient(90deg, rgba(0,0,0,0.22), rgba(255,255,255,0.09) 26%, rgba(255,255,255,0.03) 52%, rgba(0,0,0,0.08) 82%, rgba(0,0,0,0.26))",
              }}
            />
            <motion.span
              className="absolute inset-0 block bg-black"
              style={{ opacity: spineShade }}
            />
          </span>
          <span
            className={`absolute top-0 block h-full overflow-hidden rounded-r-[0.3em] [backface-visibility:hidden] ${open ? ring : ""}`}
            style={{
              left: "100%",
              width: em(book.width),
              backgroundColor: book.cloth,
              transformOrigin: "0 50%",
              transform: "rotateY(90deg)",
            }}
          >
            <svg
              viewBox={`0 0 ${book.width} ${book.height}`}
              className="absolute inset-0 block h-full w-full"
              aria-hidden
            >
              {book.cover}
              <rect
                x={9}
                width={1.4}
                height={book.height}
                fill="#000"
                opacity={0.16}
              />
              <rect
                x={10.4}
                width={1}
                height={book.height}
                fill="#fff"
                opacity={0.12}
              />
            </svg>
            <span
              className="absolute inset-0 block"
              style={{
                backgroundImage:
                  "linear-gradient(90deg, rgba(0,0,0,0.14), rgba(0,0,0,0) 9%, rgba(255,255,255,0.05) 55%, rgba(0,0,0,0.07))",
              }}
            />
            <motion.span
              className="absolute inset-0 block bg-black"
              style={{ opacity: coverShade }}
            />
          </span>
        </motion.span>
      </button>
    </motion.li>
  );
}

function Shelf({
  rows,
  className,
  openId,
  raisedId,
  focusIndex,
  entered,
  reduce,
  onToggle,
  onMove,
  onClose,
}: {
  rows: Book[][];
  className: string;
  openId: string | null;
  raisedId: string | null;
  focusIndex: number;
  entered: boolean;
  reduce: boolean;
  onToggle: (id: string, index: number) => void;
  onMove: (index: number) => void;
  onClose: () => void;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const width = shelfWidth(rows);

  const handleKey = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const last = rows.flat().length - 1;
    let next = -1;
    if (event.key === "ArrowRight" || event.key === "ArrowDown")
      next = Math.min(last, index + 1);
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = Math.max(0, index - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else if (event.key === "Escape" && openId) {
      event.preventDefault();
      onClose();
      return;
    } else return;
    event.preventDefault();
    refs.current[next]?.focus();
    onMove(next);
  };

  return (
    <div className={className}>
      <div
        className="bookcase relative overflow-hidden"
        style={{ containerType: "inline-size" }}
      >
        <div style={{ fontSize: `min(8px, calc(100cqw / ${width / 10}))` }}>
          {rows.map((row, rowIndex) => {
            const start = rows
              .slice(0, rowIndex)
              .reduce((sum, previous) => sum + previous.length, 0);
            const openIndex = row.findIndex((book) => book.id === openId);
            const spread =
              openIndex === -1 ? 0 : openSpread(row[openIndex]) / 2;
            return (
              <div key={rowIndex}>
                <ul
                  className="flex items-end justify-center"
                  style={{ gap: em(GAP), paddingTop: em(HEADROOM) }}
                >
                  {row.map((book, i) => {
                    const index = start + i;
                    const shift =
                      openIndex === -1 || i === openIndex
                        ? 0
                        : i < openIndex
                          ? -spread
                          : spread;
                    return (
                      <BookSlot
                        key={book.id}
                        book={book}
                        index={index}
                        shift={shift}
                        open={book.id === openId}
                        raised={book.id === raisedId}
                        entered={entered}
                        reduce={reduce}
                        focusable={index === focusIndex}
                        onToggle={() => onToggle(book.id, index)}
                        onKeyDown={(event) => handleKey(event, index)}
                        setRef={(node) => {
                          refs.current[index] = node;
                        }}
                      />
                    );
                  })}
                </ul>
                <div aria-hidden>
                  <div
                    className="bg-neutral-50 dark:bg-neutral-800"
                    style={{ height: em(PLANK_TOP) }}
                  />
                  <div
                    className="bg-neutral-200 dark:bg-neutral-800/50"
                    style={{ height: em(PLANK_FRONT) }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function Bookshelf({ ids }: { ids: number[] }) {
  const books = ids.slice(0, 12).map(bind);
  const [slot, choose] = useState<number | null>(Math.floor(books.length / 2));
  const [focus, move] = useState(0);
  const reduce = useReducedMotion() ?? false;
  const current = slot == null ? null : books[slot];
  const props = {
    openId: current?.id ?? null,
    raisedId: current?.id ?? null,
    focusIndex: focus,
    entered: true,
    reduce,
    onToggle: (_id: string, k: number) => {
      move(k);
      choose(slot === k ? null : k);
    },
    onMove: (k: number) => {
      move(k);
      choose(k);
    },
    onClose: () => choose(null),
  };
  if (!books.length) return null;
  const mobile =
    books.length > 7 ? [books.slice(0, 6), books.slice(6)] : [books];
  return (
    <div className="shelf">
      <Shelf className="hidden sm:block" rows={[books]} {...props} />
      <Shelf className="sm:hidden" rows={mobile} {...props} />
      <div className="line" aria-live="polite">
        {current ? (
          <>
            <div>
              {current.title}
              <small>
                {current.author} · {current.work} words
              </small>
            </div>
            <button className="shelfRead" onClick={() => visit(ids[slot!])}>
              Read ↗
            </button>
          </>
        ) : (
          <small>Select a spine to see its cover.</small>
        )}
      </div>
    </div>
  );
}
