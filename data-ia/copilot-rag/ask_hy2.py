# ask_hy2.py : ask_hy.py + new index "givaudan2" + evidence guard (number in the answer must sit in a retrieved line that carries the asked metric word).
import re, sys
import ask_hy as h
g = h.g

def _fix_line_of(self, i):
    body = self.docs[i].split("\n", 1)[-1][:60]
    p = self.corpus.find(body)
    return self.corpus.count("\n", 0, p) + 1 if p >= 0 else -1
h.Hybrid.line_of = _fix_line_of
h.FakeClient.get_collection = lambda self, name: h.Hybrid(self.real.get_collection("givaudan2"))

METRICS = {
    "growth": {"growth", "lfl", "like-for-like", "grew", "increase", "increased", "decrease", "decreased", "decline", "declined"},
    "sales": {"sales", "revenue", "revenues", "turnover"},
    "margin": {"margin"},
    "ebitda": {"ebitda"},
    "profit": {"profit", "income", "earnings"},
    "debt": {"debt", "leverage"},
    "cash": {"cash", "fcf"},
    "share": {"share", "shares", "accounted", "proportion"},
    "price": {"price", "prices"},
}
# a question word asks for a metric if it is in these groups; the evidence line must carry a word of the SAME group.
# 'share' words are NOT accepted as evidence for 'growth' (that is what produced the 24% error).

def asked_groups(question_en):
    t = set(re.findall(r"[a-z\-]+", question_en.lower()))
    return [k for k, v in METRICS.items() if t & v]

def norm(s):
    s = re.sub(r"(?<=\d),(?=\d{1,2}(?!\d))", ".", s)   # French decimal comma -> dot
    return re.sub(r"[\s,\u202f\u00a0]", "", s)

def evidence_units(ctx):
    lines, units, hdr = ctx.splitlines(), [], []
    for ln in lines:
        s = ln.strip()
        if s.startswith("|"):
            if len(hdr) < 3:
                hdr.append(s)
            units.append(" ".join(hdr) + " " + s)
        else:
            hdr = []
            for sent in re.split(r"(?<=[.;])\s+", s):
                if sent:
                    units.append(sent)
    return units

def guard(question, answer, ctx):
    groups = asked_groups(g.translate_en(question) + " " + question)
    nums = [n for n in re.findall(r"\d[\d.,\u202f]*\d|\d", answer) if not re.fullmatch(r"20\d\d", n)]
    print("guard (debug) : asked metric =", groups, "| numbers in answer =", nums)
    if not groups or not nums:
        return True
    words = set().union(*[METRICS[k] for k in groups])
    units = evidence_units(ctx)
    for n in nums:
        ok = any(norm(n) in norm(u) and (set(re.findall(r"[a-z\-]+", u.lower())) & words) for u in units)
        if not ok:
            print("guard (debug) : BLOCKED, number", n, "has no evidence line with a metric word")
            return False
    return True

_orig_gen = g.generer
def gen_guarded(prompt, *a, **k):
    ans = _orig_gen(prompt, *a, **k)
    ctx = prompt.split("CONTEXTE:", 1)[-1].split("QUESTION:", 1)[0]
    q = prompt.split("QUESTION:", 1)[-1].split("REPONSE:", 1)[0].split("R\u00c9PONSE:", 1)[0].strip()
    return ans if g.REFUS in ans or guard(q, ans, ctx) else g.REFUS
g.generer = gen_guarded

if __name__ == "__main__":
    texte, sources = g.repondre(g.question)
    print(texte)
    if sources:
        print("\nSources :")
        for s in sources:
            print(" ", s)
