"""Explicit offline plan, optional paid batch, and local candidate generation."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import tempfile

import numpy as np
from dotenv import dotenv_values
from openai import OpenAI

from passages import DIM, MODEL, plan

WORK = Path(".embedding-work")
STATE = WORK / "batch.json"
CANDIDATE = WORK / "semantic.bin"
ENDPOINT = "/v1/embeddings"


def prepare(inputs, stream):
    digest = hashlib.sha256()
    sizes = {}
    for i, segments in enumerate(inputs):
        key = f"article-{i}"
        sizes[key] = [len(s) for s in segments]
        if not segments or max(sizes[key]) > 8192 or sum(sizes[key]) > 300000:
            raise ValueError(f"Invalid input size for {key}")
        record = {
            "custom_id": key,
            "method": "POST",
            "url": ENDPOINT,
            "body": {"model": MODEL, "dimensions": DIM, "input": segments,
                     "encoding_format": "base64"},
        }
        line = (json.dumps(record, separators=(",", ":")) + "\n").encode()
        stream.write(line)
        digest.update(line)
    if stream.tell() > 200_000_000 or sum(map(len, sizes.values())) > 50000:
        raise ValueError("Exceeds single-batch limits")
    print(f"Batch input size: {stream.tell():,} bytes", flush=True)
    stream.seek(0)
    return {"digest": digest.hexdigest(), "sizes": sizes,
            "manifest": hashlib.sha256(Path("scripts/sources.json").read_bytes()).hexdigest()}


def output_lines(chunks):
    # One long article can exceed the HTTP client's default line length.
    pending = bytearray()
    for chunk in chunks:
        parts = chunk.split(b"\n")
        pending.extend(parts[0])
        if len(parts) > 1:
            yield bytes(pending)
            yield from parts[1:-1]
            pending = bytearray(parts[-1])
        if len(pending) > 16 * 1024 * 1024:
            raise ValueError("Unexpectedly large embedding row")
    if pending:
        yield bytes(pending)


def combine(lines, sizes):
    """Reject missing, duplicate or unsuccessful rows before publishing anything."""
    vectors = np.empty((len(sizes), DIM), dtype="<i2")
    seen = set()
    for line in lines:
        row = json.loads(line)
        key = row["custom_id"]
        if key not in sizes or key in seen:
            raise ValueError("Unexpected or duplicate article")
        seen.add(key)
        response = row["response"]
        if row.get("error") or not response or response["status_code"] != 200:
            raise ValueError(f"Request failed for {key}")
        body = response["body"]
        pieces = sorted(body["data"], key=lambda item: item["index"])
        if body["model"] != MODEL or len(pieces) != len(sizes[key]):
            raise ValueError(f"Incorrect model or passage count for {key}")
        total = np.zeros(DIM, dtype=np.float64)
        for j, (piece, length) in enumerate(zip(pieces, sizes[key], strict=True)):
            raw = np.frombuffer(base64.b64decode(piece["embedding"], validate=True), dtype="<f4")
            if piece["index"] != j or raw.size != DIM or not np.isfinite(raw).all() or not raw.any():
                raise ValueError(f"Invalid embedding for {key}")
            total += raw * length
        norm = np.linalg.norm(total)
        if not np.isfinite(norm) or norm == 0:
            raise ValueError(f"Invalid average for {key}")
        vectors[int(key.split("-")[1])] = np.rint(total / norm * 32767)
    if len(seen) != len(sizes):
        raise ValueError("Incomplete results")
    return vectors


def api():
    key = os.environ.get("OPENAI_API_KEY") or dotenv_values(".env.local", interpolate=False).get("OPENAI_API_KEY")
    if not key:
        raise SystemExit("OPENAI_API_KEY is missing")
    return OpenAI(api_key=key, base_url="https://api.openai.com/v1", max_retries=0)


def checkpoint(state):
    tmp = STATE.with_suffix(".tmp")
    tmp.write_text(json.dumps(state))
    tmp.replace(STATE)


def submit(folder, paid):
    if paid and STATE.exists():
        raise SystemExit("Batch already recorded. Use collect to check progress.")
    inputs, tokens = plan(folder)
    with tempfile.TemporaryFile() as stream:
        state = prepare(inputs, stream)
        if not paid:
            return
        if tokens * .065 / 1e6 > 3:
            raise SystemExit("Batch estimate exceeds $3")
        client = api()
        WORK.mkdir(exist_ok=True, mode=0o700)
        # Reserve this run before any write. Never retry a paid job blindly.
        with STATE.open("x") as f:
            json.dump(state, f)
        expiry = {"anchor": "created_at", "seconds": 172800}
        uploaded = client.files.create(file=("articles.jsonl", stream), purpose="batch",
                                       expires_after=expiry)
        state["input"] = uploaded.id
        checkpoint(state)
        batch = client.batches.create(input_file_id=uploaded.id, endpoint=ENDPOINT,
                                      completion_window="24h", output_expires_after=expiry)
        state["batch"] = batch.id
        checkpoint(state)
        print("Batch submitted:", batch.status)


def collect():
    state = json.loads(STATE.read_text())
    if "batch" not in state:
        raise SystemExit("Incomplete submission. Check remote status before retrying.")
    if state["manifest"] != hashlib.sha256(Path("scripts/sources.json").read_bytes()).hexdigest():
        raise SystemExit("Article order or source manifest changed")
    client = api()
    batch = client.batches.retrieve(state["batch"])
    print(batch.status, batch.request_counts)
    if batch.status != "completed" or not batch.output_file_id:
        return
    with client.files.with_streaming_response.content(batch.output_file_id) as response:
        vectors = combine(output_lines(response.iter_bytes(262144)), state["sizes"])
    tmp = CANDIDATE.with_suffix(".tmp")
    vectors.tofile(tmp)
    tmp.replace(CANDIDATE)
    print(f"Validated {len(vectors)} articles. Candidate saved locally for comparison.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["plan", "submit", "collect"])
    parser.add_argument("folder", nargs="?", type=Path)
    args = parser.parse_args()
    if args.action == "collect":
        collect()
    elif args.folder is None:
        parser.error("Specify the corpus folder")
    else:
        submit(args.folder, args.action == "submit")
