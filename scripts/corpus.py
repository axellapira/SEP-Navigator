"""Read local SEP paragraph and HTML files in atlas order."""
import html
import json
import re
from collections import defaultdict
from pathlib import Path

import pyarrow.parquet as pq


def corpus(folder):
    archive = {
        "epigenesis": "win2021", "johan-sturm": "win2021",
        "actualism": "win2021", "cudworth": "win2021",
        "evolutionary-genetics": "fall2021", "contracts-theories": "fall2021",
        "concepts-god": "fall2021", "punishment": "spr2021",
        "ethics-computer": "win2019",
    }
    rows = pq.read_table(folder / "sep-corpus.parquet").to_pydict()
    parts = defaultdict(list)
    for slug, paragraph in zip(rows["category"], rows["text"], strict=True):
        parts[slug].append(paragraph)
    nodes = json.loads(Path("public/atlas.json").read_text())["nodes"]
    docs, sources = [], []
    for node in nodes:
        slug = node["id"].split("/")[2]
        if slug in archive:
            page = (folder / f"sep-{slug}-{archive[slug]}.html").read_text()
            body = page.split('id="preamble">', 1)[1].split('id="bibliography">')[0]
            assert 'id="main-text"' in body, slug
            doc = html.unescape(re.sub("<[^>]*>", " ", body.replace("</p>", "\n\n")))
        else:
            doc = "\n\n".join(parts[slug])
        count = len(doc.split())
        if count < 300:
            raise ValueError(f"Missing or truncated entry: {slug} ({count})")
        docs.append(doc)
        sources.append([node["id"], count, archive.get(slug, "AiresPucrs")])

    return docs, sources
