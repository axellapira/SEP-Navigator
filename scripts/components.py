"""Compute PCA article coordinates and nearest term embeddings. No API access."""
from pathlib import Path
import hashlib
import json

import numpy as np
from sklearn.decomposition import PCA

work = Path(".embedding-work")
raw = Path("public/semantic.bin").read_bytes()
articles = np.frombuffer(raw, dtype="<i2").reshape(-1,3072).astype(np.float64)
articles /= np.linalg.norm(articles,axis=1,keepdims=True)
count = len(articles)-1
model = PCA(n_components=count,svd_solver="full")
coords = model.fit_transform(articles)
assert model.singular_values_[-1] > 1e-9
assert np.isclose(model.explained_variance_ratio_.sum(), 1)
axes = model.components_.astype(np.float32)
terms = json.loads((work/"terms.json").read_text())
assert len(terms)==len(set(map(str.casefold,terms)))==100000
lookup = {t:i for i,t in enumerate(terms)}
found = set()
scores = np.empty((len(terms),count), dtype=np.float32)
for path in [*sorted(work.glob("axis-probe-*.npz")), *sorted((work/"probes").glob("*.npz"))]:
    with np.load(path) as chunk:
        ids = [(j, lookup[t]) for j,t in enumerate(chunk["terms"].tolist()) if t in lookup]
        if not ids:
            continue
        src,dst = map(list,zip(*ids))
        v = chunk["vectors"][src]
        assert np.allclose(np.linalg.norm(v,axis=1),1,atol=.001)
        v /= np.linalg.norm(v,axis=1,keepdims=True)
        scores[dst] = v @ axes.T
        found.update(dst)
assert len(found)==len(terms), len(found)
print("Scored",len(found),"terms against",count,"components",flush=True)
out = Path("public/pca")
out.mkdir(exist_ok=True)
multi = np.array([" " in t for t in terms])
groups = [np.flatnonzero(~multi),np.flatnonzero(multi)]
def pole(values):
    result = []
    for group in groups:
        idx = group[np.argpartition(values[group],-4)[-4:]]
        result.append([[terms[i],round(float(values[i]),5)] for i in sorted(idx,key=lambda i:-values[i])])
    return result

for start in range(0,count,16):
    page = []
    for k in range(start,min(start+16,count)):
        x = coords[:,k]
        unit = float(np.abs(x).max()/32767)
        s = scores[:,k]
        page.append(dict(pc=k+1, variance=float(model.explained_variance_ratio_[k]),
                         unit=unit, values=np.rint(x/unit).astype(int).tolist(),
                         poles=[pole(-s),pole(s)]))
    (out/f"{start//16}.json").write_text(json.dumps(page,separators=(",",":"),ensure_ascii=False))
(out/"manifest.json").write_text(json.dumps(dict(sha256=hashlib.sha256(raw).hexdigest(),
    count=count,terms=len(terms),words=int((~multi).sum()))))
