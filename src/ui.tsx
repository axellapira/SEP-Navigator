import { type ButtonHTMLAttributes, useState } from "react";
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

import { ChevronRight, Search } from "lucide-react";
import { data, g, visit } from "./store";
const styles = cva(
  "btn inline-flex items-center justify-center gap-2 transition-colors",
  {
    variants: {
      variant: { default: "primary", outline: "outlineBtn", ghost: "ghost" },
    },
    defaultVariants: { variant: "outline" },
  },
);
export function Button({
  variant,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "outline" | "ghost";
}) {
  return <button className={cn(styles({ variant }), className)} {...props} />;
}
export function Rows({
  ids,
  onPick = visit,
  current,
}: {
  ids: number[];
  onPick?: (i: number) => void;
  current?: number | null;
}) {
  const [max, more] = useState(30);
  const limit = current == null ? max : Math.max(max, ids.indexOf(current) + 1);
  return (
    <>
      {ids.slice(0, limit).map((i, k) => {
        const n = data.nodes[i];
        return (
          <button
            className="row"
            aria-current={current === i ? "true" : undefined}
            key={i + "-" + k}
            onClick={() => onPick(i)}
          >
            <span>
              {n.name}
              <small>{n.topic}</small>
            </span>
            <ChevronRight />
          </button>
        );
      })}
      {ids.length > limit && (
        <Button onClick={() => more(limit + 30)}>Show more</Button>
      )}
      {!ids.length && <p>No entries here yet.</p>}
    </>
  );
}
export function Picker({
  heading,
  label,
  i,
  choose,
}: {
  heading?: boolean;
  label: string;
  i: number;
  choose: (i: number) => void;
}) {
  const [q, query] = useState<string | null>(null);
  return (
    <div className={heading ? "picker articleHeading" : "picker"}>
      {!heading && <small>{label}</small>}
      <label className="field">
        <Search />
        {heading && q === null && (
          <span aria-hidden="true">{data.nodes[i]?.name}</span>
        )}
        <input
          placeholder={heading ? label : undefined}
          aria-label={label}
          value={q ?? data.nodes[i]?.name ?? ""}
          onFocus={() => query("")}
          onClick={() => {
            if (q === null) query("");
          }}
          onBlur={() => query(null)}
          onChange={(e) => query(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") e.currentTarget.blur();
            if (e.key === "Enter" && q !== null) {
              const v = g.search(q)[0];
              if (v != null) choose(v);
              e.currentTarget.blur();
            }
          }}
        />
      </label>
      {q !== null && (
        <div className="dropdown" onMouseDown={(e) => e.preventDefault()}>
          <Rows
            ids={g.search(q, 5)}
            onPick={(v) => {
              choose(v);
              query(null);
            }}
          />
        </div>
      )}
    </div>
  );
}
