# ask_hy5.py : code picks the fact record (entity + metric class + year + period); the model never writes a number. Falls back to ask_hy4 when no fact matches.
import re
import ask_hy4 as b4
b3, g, h, W = b4.b, b4.g, b4.h, b4.W
CHF = {"chf", "franc", "francs", "swiss", "suisse", "suisses", "currency", "devise"}
GRO = {"growth", "lfl", "like", "croissance", "grew", "increase", "increased"}
SKIP = CHF | GRO | set("amount change variation total value level first nine months month half year full quarter semester period premiers mois semestre trimestre h1 9m".split())
def pcls(t):
    t = t.lower()
    return "9M" if ("nine" in t or "9m" in t or "premiers" in t) else "H1" if ("half" in t or "semest" in t or "h1" in t) else "FY"
def ccls(c):
    c = c.lower()
    return "chf" if ("chf" in c or "franc" in c) else "gro" if ("lfl" in c or "growth" in c) else "amt"
def load():
    col = h._orig(path="chroma_db").get_collection("givaudan2")
    d, out = col.get(include=["documents", "metadatas"]), []
    for i, doc, m in zip(d["ids"], d["documents"], d["metadatas"]):
        if not i.startswith("f"):
            continue
        for cl in doc.partition("] ")[2].split("; "):
            cl = cl.strip().rstrip(";")
            if " = " in cl:
                k, v = cl.rsplit(" = ", 1)
                p = k.split(" | ")
                if len(p) == 3:
                    out.append((p[0], p[1], p[2], v.strip(), m))
    return out
def select(fr, en, facts):
    qw, yrs, e = set(W(en + " " + fr)), set(re.findall(r"20\d\d", en + fr)), [x for x in b3.ents(en) if x not in SKIP]
    qc = "chf" if qw & CHF else "gro" if qw & GRO else "amt"
    qp, hits = pcls(en + " " + fr), []
    print("fact router (debug) : entity", e, "| class", qc, "| period", qp, "| years", sorted(yrs))
    for sc, yr, col, val, m in facts:
        par, _, row = sc.rpartition(" > ")
        if "givaudan" in qw and "givaudan" not in m["titre"].lower():
            continue
        if pcls(m["titre"]) != qp or (yrs and yr not in yrs) or ccls(col) != qc:
            continue
        if e and b3.ent_ok(e, set(W(row + " " + par))):
            hits.append((row, par, yr, col, val.replace(chr(8211), "-"), m))
    top = [x for x in hits if not x[1]]
    return top or hits
def say(hits, qc, qw):
    row, par, yr, col, val, m = hits[0]
    s = "%s%s, %s : %s = %s (publie ; %s ; %s ; %s)" % (row, " [" + par + "]" if par else "", yr, col, val, m["titre"], m["date"], m["source_url"])
    return s + (" -- croissance LFL (base comparable), choix par defaut." if qc == "gro" and "lfl" not in qw else "")
if __name__ == "__main__":
    fr = g.question
    import sys
    from score_router import answer_scoring
    _r = answer_scoring(fr, refusal=g.REFUS)
    if _r is not None:
        print(_r)
        sys.exit(0)
    en = g.translate_en(fr)
    hits = select(fr, en, load())
    vals = sorted(set(x[4] for x in hits))
    print("fact router (debug) : candidates", [(x[0], x[2], x[3][:14], x[4], x[5]["doc"]) for x in hits][:8])
    if len(vals) == 1:
        print(say(hits, ccls(hits[0][3]), set(W(en + " " + fr))))
    elif len(vals) > 1:
        print(g.REFUS, "(valeurs differentes trouvees :", vals, ")")
    else:
        t, s = g.repondre(fr)
        print(t)
        for y in (["Sources :"] + [" " + z for z in s]) if s else []:
            print(y)
