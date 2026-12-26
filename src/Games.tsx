import { useEffect, useRef, useState, type ReactNode } from "react";
import { layouts } from "../scripts/projection.json";
import BridgeMap from "./BridgeMap";
import { data } from "./store";
import { Button } from "./ui";
import "./middle-ground.css";
import "./games.css";

// A worked example outside the daily bank. Use the real Atlas coordinates.
const [left, right, winner] = ["Facts", "Truth", "Truthmakers"].map((name) =>
  data.nodes.findIndex((node) => node.name === name),
);

type Mode = "speed" | "middle";
export default function Games({
  initial,
  children,
  middle,
}: {
  initial: Mode | null;
  children: ReactNode;
  middle: () => void;
}) {
  const [expanded, expand] = useState(initial);
  const [loaded, load] = useState(false);
  const page = useRef<HTMLElement>(null);
  useEffect(() => {
    const surface = page.current?.closest(".surface");
    if (!surface || !expanded) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const preview = page.current?.querySelector("#" + expanded + "Preview");
    const reveal = () => {
      if (!preview) return;
      const top = surface.getBoundingClientRect().top;
      const bottom = preview.getBoundingClientRect().bottom;
      const offset = Math.min(
        bottom - top - surface.clientHeight + 12,
        preview.parentElement!.getBoundingClientRect().top - top,
      );
      if (offset > 0)
        surface.scrollBy({
          top: offset,
          behavior: reduced ? "instant" : "smooth",
        });
    };
    if (reduced) reveal();
    else preview?.addEventListener("transitionend", reveal, { once: true });
    return () => preview?.removeEventListener("transitionend", reveal);
  }, [expanded]);
  function row(
    id: Mode,
    name: string,
    description: string,
    preview: ReactNode,
  ) {
    const open = expanded === id;
    return (
      <section className="gameEdition" key={id}>
        <h2>
          <button
            className="gameOption"
            aria-label={name}
            aria-expanded={open}
            aria-controls={id + "Preview"}
            onClick={() => {
              if (id === "middle") load(true);
              expand(open ? null : id);
            }}
          >
            <span>{name}</span>
            <small>{description}</small>
            <i aria-hidden="true" />
          </button>
        </h2>
        <div className="gamePreview" id={id + "Preview"} inert={!open}>
          <div>{preview}</div>
        </div>
      </section>
    );
  }
  return (
    <main ref={page} className="gamesPage">
      <h1>Games</h1>
      {row(
        "speed",
        "Speedrun",
        "Follow citations to reach a target article in as few hops as possible.",
        children,
      )}
      {row(
        "middle",
        "Middle Ground",
        "Find the article closest to halfway between two ideas on the 3D map.",
        <div className="mapPreview">
          {loaded && (
            <BridgeMap
              coords={layouts.UMAP}
              left={left}
              right={right}
              winner={winner}
              example
            />
          )}
          <div>
            <p>
              In this example, <strong>Truthmakers</strong> sits closest to the
              midpoint between Facts and Truth.
            </p>
            <small>Five rounds · Optional 30-second timer</small>
            <Button variant="default" onClick={middle}>
              Play Middle Ground
            </Button>
          </div>
        </div>,
      )}
    </main>
  );
}
