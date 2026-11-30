# ask_hy.py : hybrid retrieval (embedding rank + BM25 keyword rank, merged) on top of ask_gen.py. Originals untouched.
import math, re, sys
import chromadb
import ask_gen as g

STOP = set("a an and are as at be by de des do does du for from has have how in is it la le les of on or que quel quelle quels quelles qui s t the to un une was were what when which who with et en au aux est sont par pour sur dans ce cette ces il elle".split())
state = {}

def toks(text):
    out = []
    for w in re.findall(r"\w+", text.lower()):
        if len(w) < 2 or w in STOP:
            continue
        if len(w) > 3 and w.endswith("s"):
            w = w[:-1]
        out.append(w)
    return out

def spy_embed_dual(q):
    en = g.translate_en(q)
    print("translation (debug) :", en)
    a, b = g.embed(q), g.embed(en)
    state["q"], state["en"] = q, en
    state["v"] = [(x + y) / 2.0 for x, y in zip(a, b)]
    return state["v"]

def cosine_dist(u, v):
    du = math.sqrt(sum(x * x for x in u)); dv = math.sqrt(sum(x * x for x in v))
    return 1.0 - sum(x * y for x, y in zip(u, v)) / (du * dv + 1e-12)

class Hybrid:
    def __init__(self, col):
        d = col.get(include=["documents", "metadatas", "embeddings"])
        self.ids, self.docs, self.metas = d["ids"], d["documents"], d["metadatas"]
        self.embs = [list(map(float, e)) for e in d["embeddings"]]
        self.toks = [toks(x) for x in self.docs]
        self.avg = sum(len(t) for t in self.toks) / max(1, len(self.toks))
        self.df = {}
        for t in self.toks:
            for w in set(t):
                self.df[w] = self.df.get(w, 0) + 1
        try:
            self.corpus = open("data/givaudan_rag_corpus.txt", encoding="utf-8").read()
        except Exception:
            self.corpus = ""

    def bm25(self, q_terms, i, k1=1.5, b=0.75):
        t = self.toks[i]; n = len(self.toks); s = 0.0
        for w in q_terms:
            f = t.count(w)
            if f:
                idf = math.log(1 + (n - self.df.get(w, 0) + 0.5) / (self.df.get(w, 0) + 0.5))
                s += idf * f * (k1 + 1) / (f + k1 * (1 - b + b * len(t) / self.avg))
        return s

    def line_of(self, i):
        p = self.corpus.find(self.docs[i][:80])
        return self.corpus.count("\n", 0, p) + 1 if p >= 0 else -1

    def query(self, query_embeddings=None, n_results=10, where=None, **kw):
        qv = state["v"]
        q_terms = sorted(set(toks(state["en"])) | set(toks(state["q"])))
        en_terms = sorted(set(toks(state["en"]))) or q_terms
        allowed = None
        if where and "annee" in where:
            allowed = set(where["annee"]["$in"])
        idx = [i for i in range(len(self.ids)) if allowed is None or self.metas[i].get("annee") in allowed]
        dist = {i: cosine_dist(qv, self.embs[i]) for i in idx}
        bm = {i: self.bm25(q_terms, i) for i in idx}
        r_e = {i: r for r, i in enumerate(sorted(idx, key=lambda i: dist[i]))}
        r_b = {i: r for r, i in enumerate(sorted([i for i in idx if bm[i] > 0], key=lambda i: -bm[i]))}
        cov = {i: sum(1 for w in en_terms if w in set(self.toks[i])) / max(1, len(en_terms)) for i in idx}
        fused = {i: 1.0 / (60 + r_e[i]) + (1.0 / (60 + r_b[i]) if i in r_b else 0.0) for i in idx}
        top = sorted(idx, key=lambda i: -fused[i])[:n_results]
        print("hybrid (debug) : terms =", en_terms)
        out_d = []
        for i in top:
            lexical_ok = (i in r_b and r_b[i] < 5 and cov[i] >= 0.5)
            d = dist[i]
            shown = min(d, g.SEUIL) if lexical_ok else d
            out_d.append(shown)
            print("  ", self.ids[i], "line", self.line_of(i), "| cos", round(d, 3), "| bm25 rank", r_b.get(i, "-"), "| coverage", round(cov[i], 2), "| kept-by-keywords" if (lexical_ok and d > g.SEUIL) else "")
        return {"ids": [[self.ids[i] for i in top]], "documents": [[self.docs[i] for i in top]],
                "metadatas": [[self.metas[i] for i in top]], "distances": [out_d]}
class FakeClient:
    def __init__(self, path):
        self.real = _orig(path=path)
    def get_collection(self, name):
        return Hybrid(self.real.get_collection(name))

_orig = chromadb.PersistentClient
chromadb.PersistentClient = lambda path: FakeClient(path)
g.embed_dual = spy_embed_dual

if __name__ == "__main__":
    texte, sources = g.repondre(g.question)
    print(texte)
    if sources:
        print("\nSources :")
        for s in sources:
            print(" ", s)
