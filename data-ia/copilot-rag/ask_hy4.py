# ask_hy4.py : ask_hy3 + column-aware table check (the number's own column header must carry the metric word and the asked year)
import re
import ask_hy3 as b
a, h, g, W = b.a, b.h, b.g, b.W
SG = chr(8211), chr(8722), "-", "%"
def num(x):
    x = a.norm(x)
    for c in SG:
        x = x.replace(c, "")
    return x
def cells(s):
    return [c.strip() for c in s.strip().strip("|").split("|")]
def guard(question, answer, ctx):
    en = g.translate_en(question) + " " + question
    grp, e = a.asked_groups(en), b.ents(g.translate_en(question))
    qt, yrs = set(W(en)), re.findall(r"20\d\d", en)
    nums = [n for n in re.findall(r"\d[\d.,]*\d|\d", answer) if not re.fullmatch(r"20\d\d", n)]
    print("guard (debug) : metric", grp, "| entity", e, "| years", yrs, "| numbers", nums)
    if not nums or not grp:
        return True
    words = set().union(*[a.METRICS[x] for x in grp])
    for n in nums:
        good = False
        for ch in ctx.split(chr(10) + "---" + chr(10)):
            lines = ch.strip().splitlines()
            title = lines[0].split("]")[0] if lines and lines[0].startswith("[") else ""
            hdr, parent = [], ""
            for ln in lines:
                s = ln.strip()
                if s.startswith("|"):
                    if len(hdr) < 3:
                        hdr.append(s)
                    cs = cells(s)
                    child = cs[0].startswith((chr(8211), "-"))
                    if not child:
                        parent = cs[0]
                    sc = parent if child else ""
                    idx = [i for i, c in enumerate(cs) if i > 0 and num(c) == num(n)]
                    ok = False
                    for i in idx:
                        hc = cells(hdr[2]) if len(hdr) > 2 else []
                        if len(hc) != len(cs) or not (set(W(hc[i])) & words):
                            continue
                        yr = ""
                        for c in cells(hdr[0])[: i + 1]:
                            if re.fullmatch(r"20\d\d", c):
                                yr = c
                        if yrs and yr and yr not in yrs:
                            continue
                        ok = True
                    us = [(s, ok)]
                else:
                    hdr, parent, sc = [], "", ""
                    us = [(u, num(n) in num(u) and bool(set(W(u)) & words)) for u in re.split(r"(?<=[.;])\s+", s)]
                for u, ok in us:
                    if not u.startswith("|"):
                        sc = u.split(" > ")[0] if " > " in u else ""
                        yy = re.findall(r"20\d\d", u.split("=")[0]) if (" | " in u and " = " in u) else []
                        if yy and yy[-1] not in yrs:
                            continue
                    ut = set(W(u + " " + title))
                    if ok and b.ent_ok(e, ut) and all(y in ut or s.startswith("|") for y in yrs):
                        if not sc or set(w for w in W(sc) if w not in h.STOP) <= qt:
                            good = True
        if not good:
            print("guard (debug) : BLOCKED", n)
            return False
    return True
a.guard = guard
if __name__ == "__main__":
    t, s = g.repondre(g.question)
    print(t)
    for x in (["Sources :"] + [" " + y for y in s]) if s else []:
        print(x)
