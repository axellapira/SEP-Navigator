// The downloadable server replaces this module with embedded public assets.
import { readFileSync } from "node:fs";
export const data = JSON.parse(
  readFileSync(new URL("../public/atlas.json", import.meta.url)),
);
export function vectorBytes() {
  return readFileSync(new URL("../public/semantic.bin", import.meta.url));
}
