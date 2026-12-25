"""Explicit, paid offline step. Cache validated term vectors and resume by chunk."""
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import tiktoken

from openai_index import api
from passages import DIM, MODEL

folder = Path(".embedding-work")
terms = json.loads((folder/"terms.json").read_text())
assert len(set(t.casefold() for t in terms)) == len(terms) == 100000
cached = {}
for path in sorted(folder.glob("axis-probe-*.npz")):
    with np.load(path) as old:
        cached.update(zip(old["terms"].tolist(), old["vectors"], strict=True))
pending = [t for t in terms if t not in cached]
target = folder/"probes"
target.mkdir(exist_ok=True)

def chunk(k):
    part = pending[k:k+1000]
    path = target/f"{k:05d}.npz"
    if path.exists():
        with np.load(path) as data:
            assert data["terms"].tolist() == part
        return
    for attempt in range(6):
        try:
            response = client.embeddings.create(input=part,model=MODEL,dimensions=DIM)
            break
        except Exception as e:
            code = getattr(e, "status_code", None)
            print("Request failed", k, type(e).__name__, code,flush=True)
            if code!=429 or attempt==5 or getattr(e,"code",None)=="insufficient_quota":
                raise SystemExit(1) from None
            time.sleep(5*(attempt+1))
    assert response.model==MODEL and [d.index for d in response.data]==list(range(len(part)))
    vectors=np.array([d.embedding for d in response.data],dtype=np.float32)
    assert vectors.shape==(len(part),DIM) and np.allclose(np.linalg.norm(vectors,axis=1),1,atol=.001)
    temp=path.with_suffix(".tmp.npz")
    np.savez(temp,terms=part,vectors=vectors)
    temp.replace(path)
    print("Saved",k,len(part),flush=True)

enc=tiktoken.get_encoding("cl100k_base")
tokens=sum(len(enc.encode(t)) for t in pending)
print("Terms needing new vectors",len(pending),"tokens",tokens,flush=True)
if sys.argv[1:]==["--submit"] and tokens<500000:
    client=api()
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(chunk, range(0,len(pending),1000)))
