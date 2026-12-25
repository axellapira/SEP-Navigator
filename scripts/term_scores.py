"""Offline cosine lookup for the Compare axes panel. No API calls."""
from pathlib import Path
import hashlib
import json
import numpy as np

work = Path(".embedding-work")
raw = Path("public/semantic.bin").read_bytes()
articles = np.frombuffer(raw, dtype="<i2").reshape(-1,3072).astype(np.float32)
articles /= np.linalg.norm(articles,axis=1,keepdims=True)
terms = json.loads((work/"terms.json").read_text())
assert len(terms) == len(set(map(str.casefold,terms))) == 100000
lookup = {t:i for i,t in enumerate(terms)}
scores = np.empty((len(terms),len(articles)),dtype="<i2")
found = set()
for path in [*sorted(work.glob("axis-probe-*.npz")), *sorted((work/"probes").glob("*.npz"))]:
    with np.load(path) as chunk:
        ids = [(j,lookup[t]) for j,t in enumerate(chunk["terms"].tolist()) if t in lookup]
        if not ids:
            continue
        src,dst = map(list,zip(*ids))
        v = chunk["vectors"][src]
        assert np.allclose(np.linalg.norm(v,axis=1),1,atol=.001)
        v /= np.linalg.norm(v,axis=1,keepdims=True)
        scores[dst] = np.rint((v @ articles.T)*10000).astype("<i2")
        found.update(dst)
assert len(found)==len(terms)
out = Path("public/terms")
out.mkdir(exist_ok=True)
size = 64
for start in range(0,len(terms),size):
    scores[start:start+size].tofile(out/f"{start//size}.bin")
(out/"index.json").write_text(json.dumps(terms,ensure_ascii=False,separators=(",",":")))
(out/"manifest.json").write_text(json.dumps(dict(sha256=hashlib.sha256(raw).hexdigest(),
    terms=len(terms),size=size,articles=len(articles))))
for word in ["Love","welfarist","game-theoretic models","Truth","Evidence","Belief"]:
    if word in lookup:
        row=scores[lookup[word]]
        print(word,row.max(),row.argmax())
