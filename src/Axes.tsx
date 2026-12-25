import { isWord, word, type useTerms } from "./terms";
import { useState, useRef } from "react";
import { ArrowLeftRight, ChevronDown } from "lucide-react";
import { parseDirection } from "./vectors.mjs";
import { data, g } from "./store";
import { normalize } from "./graph.mjs";

export const presets = [
  ["Truth", "Evidence", "Belief"],
  ["Logic", "Love", "Truth"],
  ["Justice", "Equality", "Rights"],
  ["Free Will", "Moral Responsibility", "Justice"],
  ["Consciousness", "Artificial Intelligence", "Personal Identity"],
  ["Beauty", "Truth", "Love"],
  ["Death", "The Meaning of Life", "Happiness"],
  ["Ethics", "Philosophy of Mind", "Free Will"],
  ["Skepticism", "Evidence", "Realism"],
  ["Friendship", "Trust", "Altruism"],
  ["Time", "Infinity", "Existence"],
];
const featured = [
  ...new Set([
    ...presets.flat(),
    "Democracy",
    "Desire",
    "Happiness",
    "Hope",
    "Emotion",
    "Privacy",
    "Rights",
    "Imagination",
    "Identity",
    "Existence",
    "Realism",
    "Altruism",
    "Plato",
    "Aristotle",
    "Immanuel Kant",
  ]),
];
export function seeds(key: string) {
  if (key.startsWith("/entries/")) return [g.ids.get(key)];
  const group = data.nodes.flatMap((n, i) => (n.topic === key ? [i] : []));
  return group.length
    ? group
    : data.nodes.flatMap((n, i) => (n.name === key ? [i] : []));
}
export type Direction =
  string | { label: string; weights: Map<string, number>; semantic: boolean };
export const title = (key: Direction) =>
  typeof key !== "string"
    ? key.label
    : isWord(key)
      ? key.slice(5)
      : key.startsWith("/entries/")
        ? data.nodes[g.ids.get(key)].name
        : key;
type Vocabulary = ReturnType<typeof useTerms>["vocab"];
function Axis({
  vocab,
  label,
  value,
  change,
}: {
  vocab: Vocabulary;
  label: string;
  value: Direction;
  change: (v: string) => void;
}) {
  const [q, type] = useState<string | null>(null);
  const [index, highlight] = useState(0);
  const topics = [...new Set(data.nodes.map((n) => n.topic))].sort();
  const termOptions =
    !vocab || q === null
      ? []
      : q.trim()
        ? vocab.search(q)
        : featured.filter((t) => vocab.ids.has(t.toLowerCase())).map(word);
  const references = q?.trim()
    ? [
        ...topics
          .filter((t) => normalize(t).includes(normalize(q)))
          .slice(0, 4),
        ...g.search(q, 12).map((i: number) => data.nodes[i].id),
      ]
    : vocab
      ? topics
      : [...featured, ...topics.filter((t) => !featured.includes(t))];
  const options =
    q === null
      ? []
      : [
          ...termOptions.slice(0, 3),
          ...references.slice(0, 2),
          ...termOptions.slice(3),
          ...references.slice(2),
        ];
  const kind = (key: Direction) =>
    typeof key !== "string"
      ? "Custom"
      : isWord(key)
        ? title(key).includes(" ")
          ? "Phrase"
          : "Word"
        : topics.includes(key)
          ? "Topic"
          : "Article";
  function pick(key: string) {
    change(key);
    type(null);
  }
  return (
    <div className="axisField">
      <label>
        {label}
        <input
          aria-label={label + " axis"}
          placeholder={vocab ? "Search vocabulary…" : "Find a concept…"}
          value={q ?? title(value)}
          onFocus={() => {
            type("");
            highlight(0);
          }}
          onClick={() => {
            if (q === null) {
              type("");
              highlight(0);
            }
          }}
          onBlur={() => type(null)}
          onChange={(e) => {
            type(e.target.value);
            highlight(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.blur();
            if (e.key === "Enter" && options[index]) {
              pick(options[index]);
              e.currentTarget.blur();
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const next = Math.max(
                0,
                Math.min(
                  options.length - 1,
                  index + (e.key === "ArrowDown" ? 1 : -1),
                ),
              );
              highlight(next);
              e.currentTarget.parentElement?.nextElementSibling?.children[
                next
              ]?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        <small>{kind(value)}</small>
        <ChevronDown />
      </label>
      {q !== null && (
        <div className="axisMenu" onMouseDown={(e) => e.preventDefault()}>
          {options.map((key, k) => (
            <button
              key={key}
              tabIndex={-1}
              className={k === index ? "highlight" : ""}
              onClick={() => pick(key)}
            >
              {title(key)}
              <small>{kind(key)}</small>
            </button>
          ))}
          {!options.length && <p>No matches</p>}
        </div>
      )}
    </div>
  );
}
export function Axes({
  vocab,
  values,
  change,
  context,
  toggle,
  features,
  vectors,
}: {
  vocab: Vocabulary;
  values: Direction[];
  change: (p: Direction[]) => void;
  context: boolean;
  toggle: (b: boolean) => void;
  features: string[];
  vectors: Float32Array[];
}) {
  const [semantic, setSemantic] = useState(true);
  const [target, setTarget] = useState(0);
  const [error, report] = useState("");
  const editor = useRef<HTMLDetailsElement>(null);
  const update = (k: number, v: Direction) =>
    change(values.map((old, index) => (index === k ? v : old)));
  return (
    <>
      <div className="axisControls">
        {values.map((v, k) => (
          <Axis
            key={k}
            vocab={vocab}
            label={"XYZ"[k]}
            value={v}
            change={(key) => update(k, key)}
          />
        ))}
        <button
          title="Swap X and Y"
          aria-label="Swap axes"
          onClick={() => change([values[1], values[0], values[2]])}
        >
          <ArrowLeftRight />
        </button>
        <select
          aria-label="Example triples"
          value=""
          onChange={(e) =>
            change(
              presets[Number(e.target.value)].map((v) => (vocab ? word(v) : v)),
            )
          }
        >
          <option disabled value="">
            Try a trio
          </option>
          {presets.map((p, k) => (
            <option value={k} key={p[0]}>
              {p.join(" × ")}
            </option>
          ))}
        </select>
      </div>
      {values.some((v) => typeof v === "string" && !isWord(v)) && (
        <label className="axisContext">
          <input
            type="checkbox"
            checked={context}
            onChange={(e) => toggle(e.target.checked)}
          />
          Include nearby citations for articles and topics
        </label>
      )}
      <details className="directionEditor" ref={editor}>
        <summary>Custom projection vector</summary>
        <label className="axisContext">
          <input
            type="checkbox"
            checked={semantic}
            onChange={(e) => setSemantic(e.target.checked)}
          />
          Full-text vector
        </label>
        {semantic ? (
          <p>
            Paste {vectors[0].length.toLocaleString("en-US")} weights in model
            order, or mix article vectors by URL slug. For example, {"‘"}love
            {"’"} minus {"‘"}justice{"’"} measures which article a text
            resembles more.{" "}
            <a href="./semantic.bin" download>
              Download vectors
            </a>{" "}
            ·{" "}
            <a href="./atlas.json" download>
              Article order
            </a>
          </p>
        ) : (
          <p>
            Use legacy title words and citation features in{" "}
            <a
              download="features.json"
              href={
                "data:application/json;charset=utf-8," +
                encodeURIComponent(JSON.stringify(features))
              }
            >
              feature order
            </a>
            .
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            try {
              const input = String(form.get("weights")).trim();
              let weights: Map<string, number>;
              if (semantic && !input.startsWith("[")) {
                const slugs = data.nodes.map((n) => n.id.split("/")[2]);
                const blend = parseDirection(input, slugs);
                const vector = new Float64Array(vectors[0].length);
                for (const [key, w] of blend) {
                  const v = vectors[slugs.indexOf(key)];
                  for (let k = 0; k < v.length; k++) vector[k] += w * v[k];
                }
                weights = parseDirection(
                  JSON.stringify(Array.from(vector)),
                  Array.from(vector, (_, k) => String(k)),
                );
              } else
                weights = parseDirection(
                  input,
                  semantic
                    ? Array.from({ length: vectors[0].length }, (_, k) =>
                        String(k),
                      )
                    : features,
                );
              update(target, {
                label: String(form.get("label")).trim() || "Custom",
                weights,
                semantic,
              });
              report("");
              editor.current!.open = false;
            } catch (err) {
              report((err as Error).message);
            }
          }}
        >
          <select
            aria-label="Custom axis"
            value={target}
            onChange={(e) => setTarget(Number(e.target.value))}
          >
            {["X", "Y", "Z"].map((a, k) => (
              <option key={a} value={k}>
                {a}
              </option>
            ))}
          </select>
          <input
            name="label"
            aria-label="Vector name"
            maxLength={50}
            placeholder="Name your vector"
          />
          <textarea
            name="weights"
            aria-label="Vector weights"
            defaultValue={'{"love": 1, "justice": -1}'}
          />
          <button type="submit" className="btn primary">
            Apply vector
          </button>
        </form>
        {error && <p aria-live="polite">{error}</p>}
      </details>
    </>
  );
}
