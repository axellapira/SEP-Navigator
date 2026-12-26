// The only data in this download is already public on the static site.
import { build } from "esbuild";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const { outputFiles, metafile } = await build({
  entryPoints: ["mcp.mjs"],
  bundle: true,
  platform: "node",
  target: "node22",
  format: "cjs",
  write: false,
  metafile: true,
  plugins: [
    {
      name: "offline-atlas",
      setup(builder) {
        builder.onLoad({ filter: /[/\\]src[/\\]mcp-assets\.mjs$/ }, () => ({
          contents: `
          export const data = ${readFileSync("public/atlas.json", "utf8")};
          export const vectorBytes = () => Buffer.from("${readFileSync("public/semantic.bin").toString("base64")}","base64");
        `,
        }));
      },
    },
  ],
});
const packages = new Set(
  Object.keys(metafile.inputs)
    .map((file) => file.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1])
    .filter(Boolean),
);
const notices = [];
for (const folder of [...packages].sort()) {
  const file = readdirSync(folder).find((name) =>
    /^licen[sc]e(\.(md|txt))?$/i.test(name),
  );
  if (!file) throw Error("Missing license for " + folder);
  notices.push(folder + "\n" + readFileSync(folder + "/" + file, "utf8"));
}
writeFileSync(
  "public/sep-navigator.cjs",
  outputFiles[0].text +
    "\n" +
    notices
      .join("\n")
      .split("\n")
      .map((line) => "// " + line)
      .join("\n"),
);
