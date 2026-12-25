"""Build three static 3D layouts and shared full-dimensional neighbour lists."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from sklearn.decomposition import PCA
from sklearn.manifold import TSNE


def scale(x):
    # Preserve aspect ratios, including the relative variance of PCA axes.
    low, high = x.min(axis=0), x.max(axis=0)
    return np.rint(5000 + 10000 * (x - (low + high) / 2) / (high - low).max()).astype(int)


source = Path(sys.argv[1])
count = len(json.loads(Path("scripts/sources.json").read_text()))
raw = source.read_bytes()
vectors = np.frombuffer(raw, dtype="<i2").reshape(count, 3072).astype(np.float32)
vectors /= np.linalg.norm(vectors, axis=1)[:, None]
similarities = vectors @ vectors.T
np.fill_diagonal(similarities, 1)
nearest = np.argsort(-similarities, axis=1)[:, :14]
assert np.array_equal(nearest[:, 0], np.arange(count))
distances = np.sqrt(np.maximum(0, 2 - 2 * similarities))
xyz = TSNE(n_components=3, metric="precomputed", perplexity=30,
           init="random", random_state=2021, max_iter=750).fit_transform(distances)
umap = subprocess.check_output(["node", "scripts/umap.mjs"], text=True, input=json.dumps({
    "indices": nearest.tolist(),
    "distances": (1 - np.take_along_axis(similarities, nearest, axis=1)).tolist()
}))
pca = PCA(n_components=3, svd_solver="randomized", random_state=2021).fit_transform(vectors)
Path("scripts/projection.json").write_text(json.dumps({
    "sha256": hashlib.sha256(raw).hexdigest(),
    "rows": np.column_stack((scale(xyz), nearest[:, 1:])).tolist(),
    "layouts": {"UMAP": scale(np.array(json.loads(umap))).tolist(),
                "PCA": scale(pca).tolist()}
}, separators=(",", ":")))
