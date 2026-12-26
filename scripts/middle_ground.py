"""Generate the static Middle Ground rounds from the same vectors used by Atlas.
Run after rebuilding the article embeddings and public/atlas.json.
"""
import json
from pathlib import Path
from random import Random
import numpy as np

nodes = json.loads(Path("public/atlas.json").read_text())["nodes"]
v = np.fromfile("public/semantic.bin", dtype="<i2").reshape(len(nodes), 3072).astype(np.float64)
v /= np.linalg.norm(v, axis=1, keepdims=True)
sim = v @ v.T
rng = Random(212)


def midpoint_scores(a, b):
    # For unit candidates the nearest neighbour of (a+b)/2 also maximises
    # cosine with a+b. Use the cached Gram matrix to score all 1,746 articles.
    scores = (sim[a] + sim[b]) / np.sqrt(2 + 2 * sim[a, b])
    scores[[a, b]] = -1
    return scores


def make_round(a, b, scores, choices):
    return [a, b, [
        [i, round(scores[i], 3), round(sim[a, i], 3), round(sim[b, i], 3)]
        for i in choices
    ]]


pool = [
    i for i, n in enumerate(nodes)
    if n["incoming"] >= 9 and len(n["name"]) <= 25 and not n["name"].endswith(".")
]
short = np.array([len(n["name"]) <= 38 and n["incoming"] >= 4 and not n["name"].endswith(".") for n in nodes])
openers = [i for i in pool if len(nodes[i]["name"]) <= 16 and nodes[i]["c"] != 1]
# Preserve the five hand-picked rounds from the original preview.
names = [n["name"] for n in nodes]
rounds = []
for row in [
    ("Death", "Happiness", "Afterlife", "Well-Being", "Pleasure", "Hedonism"),
    ("Consciousness", "Artificial Intelligence", "Dualism", "The Turing Test", "Self-Consciousness", "The Computational Theory of Mind"),
    ("Friendship", "Democracy", "The Common Good", "Love", "Voting Methods", "Civil Disobedience"),
    ("Free Will", "Forgiveness", "Causal Determinism", "Justice", "Moral Responsibility", "Emotion"),
    ("Justice", "Freedom of Speech", "Civil Disobedience", "The Limits of Law", "Privacy", "Equality"),
]:
    a, b, *choices = map(names.index, row)
    score = midpoint_scores(a, b)
    assert score.argmax() in choices
    rounds.append(make_round(a, b, score, choices))
used = set()
seen = {tuple(sorted((a, b))) for a, b, _ in rounds}
uses = [0] * len(nodes)
for _ in range(200000):
    opening = len(rounds) % 5 == 0
    a, b = rng.sample(openers if opening else pool, 2)
    if (min(a, b), max(a, b)) in seen or sim[a, b] > .72:
        continue
    seen.add((min(a, b), max(a, b)))
    score = midpoint_scores(a, b)
    winner = int(score.argmax())
    best = score[winner]
    if opening and len(nodes[winner]["name"]) > 27:
        continue
    if (not short[winner] or uses[winner] >= 10 or best < .76 or
        abs(sim[a, winner]-sim[b, winner]) > .095 or
        best - np.partition(score, -2)[-2] < .007):
        continue
    # Offer one answer leaning each way and another plausible bridge.
    diff = sim[a] - sim[b]
    plausible = (score < best - .042) & (score > best - .16) & short
    choices = [winner]
    for mask in (diff > .08, diff < -.08, abs(diff) <= .08):
        options = np.flatnonzero(mask & plausible)
        if not len(options):
            break
        top = options[score[options].argsort()[-12:]]
        choices.append(int(rng.choice(top)))
    if len(choices) != 4:
        continue
    articles = {a, b, *choices}
    if used & articles:
        continue
    used.update(articles)
    uses[winner] += 1
    rng.shuffle(choices)
    rounds.append(make_round(a, b, score, choices))
    if len(rounds) % 5 == 0:
        # Open with a short pair so players can learn the rule.
        rounds[-4:] = sorted(rounds[-4:], key=lambda r: sum(len(nodes[i]["name"]) for i in r[:2]))
        used.clear()
    if len(rounds) == 2000:
        break
print(len(rounds), "rounds")
assert len(rounds) == 2000
Path("src/middle-ground.json").write_text("[\n"+",\n".join(json.dumps(r,separators=(",",":")) for r in rounds)+"\n]\n")
