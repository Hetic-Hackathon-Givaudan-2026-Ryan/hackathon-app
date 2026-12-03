# test_copilot.py : runs a copilot script on every question of a pipe-delimited CSV and scores it.
# Usage: python test_copilot.py [script=ask_hy5.py] [csv=gold_facts.csv]
import csv, re, subprocess, sys, os, collections
script = sys.argv[1] if len(sys.argv) > 1 else "ask_hy5.py"
path = sys.argv[2] if len(sys.argv) > 2 else "gold_facts.csv"
env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8")
REF = ("ne trouve pas", "cannot find", "can't find", "not find", "pas dans les sources")
def norm(t):
    t = t.replace(chr(160), "").replace(chr(8239), "").replace(",", "").replace(" ", "")
    return t.replace(chr(8211), "-").replace(chr(8722), "-")
def has(txt, v):
    return bool(v) and re.search(r"(?<![\d.])" + re.escape(norm(v)) + r"(?![\d])", norm(txt)) is not None
rows = list(csv.DictReader(open(path, encoding="utf-8-sig"), delimiter="|"))
out, cnt = [], collections.Counter()
for r in rows:
    p = subprocess.run([sys.executable, script, r["question"]], capture_output=True, text=True, encoding="utf-8", env=env, timeout=600)
    ans = p.stdout
    keep = []
    for ln in ans.splitlines():
        if ln.lower().startswith(("source", "guard", "fact router", "contexte")):
            if ln.lower().startswith("source"):
                break
            continue
        keep.append(ln)
    ans = " ".join(keep)
    refused = any(k in ans.lower() for k in REF)
    if r["kind"] == "out":
        v = "OK" if refused else "WRONG(no refusal)"
    elif refused:
        v = "REFUSED"
    else:
        e, w = has(ans, r["expected"]), has(ans, r["wrong"])
        v = "OK" if e and not w else "MIXED" if e and w else "WRONG" if w else "OTHER"
    cnt[v] += 1
    print(r["id"], v, "|", ans[:140].strip(), flush=True)
    out.append([r["id"], v, ans[:300]])
csv.writer(open("results_" + script.replace(".py", "") + ".csv", "w", newline="", encoding="utf-8-sig")).writerows([["id", "verdict", "answer"]] + out)
print("SUMMARY", script, dict(cnt), "of", len(rows))
