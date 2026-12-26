import { Gamepad2, Map as MapIcon } from "lucide-react";

export const pages = ["Atlas", "Speedrun"];
export const icons = [MapIcon, Gamepad2];

export const homePages = [...pages, "Middle Ground"];
export const pageHashes = [
  ...homePages.map((name) => "#" + name.toLowerCase().replaceAll(" ", "-")),
  "#middle-ground-blend",
];
