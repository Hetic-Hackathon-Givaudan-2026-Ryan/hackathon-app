# ask_hy3.py : ask_hy2 + guard checks entity, period and table scope; abbreviation-aware retrieval (APAC = Asia Pacific)
import re
import ask_hy2 as a
h, g = a.h, a.g
W = lambda t: re.findall(r"[a-z0-9]+", t.lower())
MW = set().union(*a.METRICS.values())
def ents(q):
    return [w for w in W(q) if w not in h.STOP and w not in MW and w not in ("givaudan", "s") and not re.fullmatch(r"20\d\d", w) and len(w) > 1]
def abbrs(e):
    out = {}
    for x, y in zip(e, e[1:]):
        for i in range(1, 4):
            for j in range(1, 5):
                out.setdefault(x[:i] + y[:j], (x, y))
    return out
def ent_ok(e, toks):
    ab, ok = abbrs(e), set()
    for t in toks & set(ab):
        ok |= set(ab[t])
    return all(w in toks or w in ok for w in e)
_oq = h.Hybrid.query
def query(self, *x, **k):
    e = ents(h.state["en"])
    for ab, ws in abbrs(e).items():
        if ab in self.df:
            for t in self.toks:
                if ab in t:
                    t.extend(w for w in ws if w not in t)
    k["n_results"] = 20
    return _oq(self, *x, **k)
h.Hybrid.query = query
def guard(question, answer, ctx):
    en = g.translate_en(question) + " " + question
    grp, e = a.asked_groups(en), ents(g.translate_en(question))
    qt = set(W(en)); yrs = re.findall(r"20\d\d", en)
    nums = [n for n in re.findall(r"\d[\d.," + chr(8239) + r"]*\d|\d", answer) if not re.fullmatch(r"20\d\d", n)]
    print("guard (debug) : metric", grp, "| entity", e, "| years", yrs, "| numbers", nums)
    if not nums or not grp:
        return True
    words = set().union(*[a.METRICS[x] for x in grp])
    for n in nums:
        good = False
        for ch in ctx.split("\n---\n"):
            lines = ch.strip().splitlines()
            title = lines[0] if lines and lines[0].startswith("[") else ""
            hdr, parent = [], ""
            for ln in lines:
                s = ln.strip()
                if s.startswith("|"):
                    if len(hdr) < 3:
                        hdr.append(s)
                    cell = s.strip("|").split("|")[0].strip()
                    child = cell.startswith((chr(8211), "-"))
                    if not child:
                        parent = cell
                    us = [" ".join(hdr) + " " + s]
                    sc = parent if child else ""
                else:
                    hdr, parent, sc = [], "", ""
                    us = re.split(r"(?<=[.;])\s+", s)
                for u in us:
                    ut = set(W(u + " " + title))
                    if a.norm(n) not in a.norm(u) or not (ut & words) or not ent_ok(e, ut):
                        continue
                    if yrs and not all(y in ut for y in yrs):
                        continue
                    if sc and not set(w for w in W(sc) if w not in h.STOP) <= qt:
                        continue
                    good = True
        if not good:
            print("guard (debug) : BLOCKED", n)
            return False
    return True
a.guard = guard
if __name__ == "__main__":
    t, s = g.repondre(g.question)
    print(t)
    for x in (["\nSources :"] + [" " + y for y in s]) if s else []:
        print(x)
