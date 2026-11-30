# build_index4.py : adds ONE self-contained fact sentence per table row (all columns) to collection "givaudan2". Resumable, batched.
import json, urllib.request, time, chromadb
from ollama_util import embed
exec(open("build_index2.py", encoding="utf-8-sig").read().split("client = chromadb")[0])
GL = {"LFL": "LFL (like-for-like growth)", "CHF %": "CHF % (change in Swiss francs)"}
def cl(x):
    for k, v in GL.items():
        if k in x and v not in x:
            x = x.replace(k, v)
    return x
def facts(titre, text):
    for h, kind, body in blocks(text):
        rows = [[c.strip() for c in r.strip().strip("|").split("|")] for r in body.split(chr(10))] if kind == "table" else []
        if len(rows) < 4:
            continue
        yrs, hd, last, par = [], rows[2], "", ""
        for c in rows[0]:
            last = c if c else last
            yrs.append(last)
        for r in rows[3:]:
            if len(r) != len(hd):
                continue
            ch = r[0].startswith((chr(8211), "-"))
            lab = r[0].lstrip(chr(8211) + "- ")
            if not ch:
                par = lab
            sc = par + " > " + lab if ch else lab
            cs = [sc + " | " + yrs[i] + " | " + cl(hd[i]) + " = " + r[i] + ";" for i in range(1, len(r)) if r[i]]
            if cs:
                yield "[" + titre + " | " + h + "] " + " ".join(cs)
def emb(t):
    return [embed(x) for x in t]
    try:
        q = urllib.request.Request("http://localhost:11434/api/embed", json.dumps({"model": "nomic-embed-text", "input": t}).encode(), {"Content-Type": "application/json"})
        v = json.load(urllib.request.urlopen(q, timeout=300))["embeddings"]
        if len(v) == len(t):
            return v
    except Exception:
        pass
    return [embed(x) for x in t]
col = chromadb.PersistentClient(path="chroma_db").get_or_create_collection("givaudan2", metadata={"hnsw:space": "cosine"})
done, todo = set(col.get(include=[])["ids"]), []
keep = []
for num, d in docs:
    sh = alinea(d)
    i = next((i for i, (o, t, s) in enumerate(keep) if sh and len(sh & s) / len(sh) > 0.6), None)
    if i is None:
        keep.append((num, d, sh))
    elif cleanliness(d) > cleanliness(keep[i][1]):
        keep[i] = (num, d, sh)
for num, d, sh in keep:
    titre = champ(d, "Titre"); an = re.search(r"(20\d\d)", titre)
    m = {"doc": num, "titre": titre, "source_url": champ(d, "Source"), "date": champ(d, "Date"), "annee": int(an.group(1)) if an else 0}
    todo += [("f%d-%d" % (num, k), f, m) for k, f in enumerate(facts(titre, d)) if "f%d-%d" % (num, k) not in done]
print("fact sentences to add:", len(todo), flush=True)
for i in range(0, len(todo), 25):
    b = todo[i:i + 25]
    col.add(ids=[x[0] for x in b], documents=[x[1] for x in b], embeddings=emb([x[1] for x in b]), metadatas=[x[2] for x in b])
    print("done", min(i + 25, len(todo)), "/", len(todo), flush=True)
print("Total passages:", col.count())


