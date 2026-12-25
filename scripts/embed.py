"""Build the static LSA index from the paragraph corpus and nine archive files."""
import json
import sys
from corpus import corpus
from pathlib import Path

import numpy as np
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

folder = Path(sys.argv[1])
docs, sources = corpus(folder)
print(len(docs), sum(s[1] for s in sources), flush=True)
# Every paragraph contributes. Remove ubiquitous terms and single-document
# vocabulary, which cannot help identify similarities between documents.
matrix = TfidfVectorizer(stop_words="english", min_df=3, max_df=.55,
                         sublinear_tf=True, dtype=np.float32).fit_transform(docs)
print(matrix.shape, flush=True)
latent = TruncatedSVD(n_components=192, random_state=2021, n_iter=7).fit_transform(matrix)
vectors = normalize(latent)
assert np.allclose(np.linalg.norm(vectors, axis=1), 1)
np.rint(vectors * 32767).astype("<i2").tofile("public/semantic.bin")
Path("scripts/sources.json").write_text(json.dumps(sources, separators=(",", ":")))
