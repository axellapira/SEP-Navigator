"""Build the reviewed 3D game from Atlas coordinates and full-text vectors."""
import json
from pathlib import Path
from random import Random

import numpy as np

nodes = json.loads(Path("public/atlas.json").read_text())["nodes"]
names = [n["name"] for n in nodes]
coords = np.array(json.loads(Path("scripts/projection.json").read_text())["layouts"]["UMAP"])
vectors = np.fromfile("public/semantic.bin", dtype="<i2").reshape(len(nodes), 3072).astype(float)
vectors /= np.linalg.norm(vectors, axis=1, keepdims=True)
sim = vectors @ vectors.T
rng = Random(44)
rounds = []
# Keep the original comparison and avoid near-synonyms found during playtesting.
alternatives = {
    "The Meaning of Life": ["Afterlife", "Well-Being", "Value Theory"],
    "Evidence": ["Experimental Philosophy", "Decision Theory", "Philosophy of Statistics"],
    "Philosophy of Medicine": ["Human Enhancement", "Disability and Justice", "The Human Genome Project"],
}
# Measure the full archive once. Percentiles adapt when the layout is regenerated.
left_ids, right_ids = np.triu_indices(len(nodes), 1)
separation = np.linalg.norm(coords[left_ids] - coords[right_ids], axis=1)
near, far = np.quantile(separation, [.14, .50])
similarity_limit = np.quantile(sim[left_ids, right_ids], .90)
lines = Path("scripts/map-pairs.txt").read_text().splitlines()
for start in range(0, len(lines), 5):
    group = [line.split("|") for line in lines[start:start+5]]
    used = {names.index(title) for row in group for title in row[:3]}
    assert len(used) == 15
    # Alternate familiar and more distant clues, ending on a long stretch.
    for slot, (left, right, expected, why) in enumerate(group):
        a, b = names.index(left), names.index(right)
        span = np.linalg.norm(coords[a] - coords[b])
        if slot in (0, 2):
            assert span < near, left
        else:
            assert sim[a,b] < similarity_limit, left
            assert (span > far if slot == 4 else near <= span <= far), left
        mid = (coords[a] + coords[b]) / 2
        d = np.linalg.norm(coords - mid, axis=1) / np.linalg.norm(coords[a] - mid)
        d[[a,b]] = np.inf
        w = int(d.argmin())
        # Reject the pair if the actual nearest article fails review or semantic checks.
        s = (sim[a]+sim[b]) / np.sqrt(2+2*sim[a,b])
        s[[a,b]] = -1
        assert names[w] == expected and d[w] < .68, left
        assert min(sim[a,w],sim[b,w]) > .59 and abs(sim[a,w]-sim[b,w]) < .085, left
        assert (s > s[w]).sum() < 5 and s[w] > .73, left
        choices = [w]
        if expected in alternatives:
            choices.extend(names.index(t) for t in alternatives[expected])
        else:
            # Prefer plausible alternatives that lean towards opposite clues.
            diff = sim[a]-sim[b]
            for lean in [1,-1,0]:
                pool = [i for i in range(len(nodes)) if i not in used and
                        d[w]+.12 < d[i] < 4 and len(names[i]) <= 28 and s[i] < s[w]-.025]
                rank = lambda i: s[i] + .3*lean*diff[i] - .05*abs(d[i]-(.85 if not lean else 1.1))
                i = max(pool,key=rank)
                choices.append(i)
                used.add(i)
        assert all(d[i] > d[w]+.12 for i in choices[1:]), left
        used.update(choices)
        rng.shuffle(choices)
        rounds.append([[a,b,[[i,round(s[i],3),round(sim[a,i],3),round(sim[b,i],3)] for i in choices]],why])
assert len(rounds) % 5 == 0
Path("src/map-rounds.json").write_text("[\n"+",\n".join(json.dumps(r,ensure_ascii=False) for r in rounds)+"\n]\n")
