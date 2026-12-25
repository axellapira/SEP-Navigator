"""Plan non-overlapping, paragraph-aligned inputs without dropping long entries."""
import json
from pathlib import Path
import re
import sys

import tiktoken

from corpus import corpus

MODEL = "text-embedding-3-large"
DIM = 3072


def chunks(doc, tokenizer, target=1024):
    pending = []
    for paragraph in re.split(r"\n\s*\n", doc):
        text = " ".join(paragraph.split())
        if not text:
            continue
        tokens = tokenizer.encode_ordinary(text + "\n\n")
        if pending and len(pending) + len(tokens) > target:
            yield pending
            pending = []
        # A long paragraph may occupy an entire input by itself.
        while len(tokens) > 2 * target:
            yield tokens[:target]
            tokens = tokens[target:]
        pending.extend(tokens)
    if pending:
        yield pending


def plan(folder):
    docs, sources = corpus(folder)
    if sources != json.loads(Path("scripts/sources.json").read_text()):
        raise ValueError("Source manifest changed. Check coverage before embedding.")
    enc = tiktoken.get_encoding("cl100k_base")
    inputs = [list(chunks(doc, enc)) for doc in docs]
    if not all(inputs):
        raise ValueError("Empty article")
    sizes = [len(chunk) for entry in inputs for chunk in entry]
    total = sum(sizes)
    print(f"{len(inputs)} entries, {len(sizes)} passages, {total:,} tokens. "
          f"Longest passage {max(sizes):,} tokens. "
          f"Standard ${total * .13 / 1e6:.4f}, batch ${total * .065 / 1e6:.4f}", flush=True)
    return inputs, total


if __name__ == "__main__":
    plan(Path(sys.argv[1]))
