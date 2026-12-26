"""Prepare an optional private reading library from the embedding source files."""
import argparse
import json
from pathlib import Path

from corpus import corpus

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("folder", type=Path)
args = parser.parse_args()
docs, sources = corpus(args.folder)
if sources != json.loads(Path("scripts/sources.json").read_text()):
    raise ValueError("Corpus does not match the embedding source manifest")
target = Path(".embedding-work/mcp-text.json")
target.parent.mkdir(exist_ok=True)
with target.open("w") as output:
    json.dump({row[0]: {"edition": row[2], "text": doc}
               for row, doc in zip(sources, docs, strict=True)}, output, ensure_ascii=False)
print(f"Prepared {len(docs)} local entries in {target.resolve()}")

config = target.with_name("mcp-config.json")
args = [str(Path("mcp.mjs").resolve()), "--texts", str(target.resolve())]
config.write_text(json.dumps({"mcpServers": {"sep": {"command": "node", "args": args}}}, indent=2) + "\n")
print(f"Local client configuration: {config.resolve()}")
