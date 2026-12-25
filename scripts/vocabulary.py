"""Choose standalone word and phrase probes from the local article corpus."""
import json
import re
import sys
from collections import Counter
from pathlib import Path

import tiktoken
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS
from corpus import corpus

work = Path(".embedding-work")
work.mkdir(exist_ok=True)
docs, _ = corpus(Path(sys.argv[1]))
stop = ENGLISH_STOP_WORDS | set("does did doing having according example argued argues says just like however thus hence claim called following say given discussion case cases section et al iii www https html doi used using sep entry entries way view use make said particular notes argument really taken possible important widely generally often namely different second considered regards merely sense fact simply terms new point".split())
words, pairs = Counter(), Counter()
pattern = re.compile(r"\b[^\W\d_]{3,}(?:[-’'][^\W\d_]+)*\b|[^\s\w]+|\w+")
for doc in docs:
    tokens = [t if t not in stop and len(t)>=3 and t[0].isalpha() and t[-1].isalpha() and not t.endswith(("’s","'s")) else None for t in pattern.findall(doc.lower())]
    words.update(set(tokens)-{None})
    pairs.update({(a,b) for a,b in zip(tokens,tokens[1:]) if a and b and a!=b})
nodes = json.loads(Path("public/atlas.json").read_text())["nodes"]
terms = {}
for n in nodes:
    for t in (n["name"], n["topic"]):
        terms.setdefault(t.casefold(), t)
for t in sorted(words, key=lambda w:(-words[w], w)):
    if words[t]<3 or len(terms)>=42000:
        break
    terms.setdefault(t.casefold(), t)
print("titles, topics and words",len(terms))
# Reward collocations recurring in different entries, discount ubiquitous words.
def strength(pair):
    a,b=pair
    return pairs[pair]**1.6/(words[a]*words[b])**.5
for pair in sorted((p for p in pairs if pairs[p]>=2),key=lambda p:(-strength(p),p)):
    if len(terms)>=100000:
        break
    t=" ".join(pair)
    terms.setdefault(t.casefold(),t)
assert len(terms)==100000
vocab=list(terms.values())
enc=tiktoken.get_encoding("cl100k_base")
print(len(vocab),sum(len(enc.encode(t)) for t in vocab))
print(vocab[::4703])
(work/"terms.json").write_text(json.dumps(vocab,ensure_ascii=False))
