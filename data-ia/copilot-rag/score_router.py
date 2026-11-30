"""Score router for the Givaudan copilot: answers score and ranking questions from the CSV, no LLM.

answer_scoring(question, refusal) -> str or None
  None -> not a scoring question, let the RAG pipeline answer
  str  -> final answer, already ending with a line that starts with "source"
"""
import difflib
import os
import re
import unicodedata

import pandas as pd

CSV_NAME = "prospects_scores_site_sans_noms.csv"
CSV_PATH = os.environ.get("SCORES_CSV", os.path.join(os.path.dirname(os.path.abspath(__file__)), CSV_NAME))
SOURCE_LINE = "source: " + CSV_NAME

# Exact column names of prospects_scores_site_sans_noms.csv
COLS = {
    "name": "Nom",
    "score": "Score_Total_100",
    "rank": "Rang",
    "fit": "Fit_35",
    "size": "Taille_15",
    "innovation": "Innovation_10",
    "opportunity": "Opportunite_30",
    "accessibility": "Accessibilite_10",
}
LABELS = {
    "fr": {"fit": "Fit", "size": "Taille", "innovation": "Innovation",
           "opportunity": "Opportunité", "accessibility": "Accessibilité"},
    "en": {"fit": "Fit", "size": "Size", "innovation": "Innovation",
           "opportunity": "Opportunity", "accessibility": "Accessibility"},
}

FR_WORDS = {"quel", "quelle", "quels", "quelles", "le", "la", "les", "de", "du", "des", "est",
            "entreprise", "entreprises", "meilleures", "meilleurs", "classement", "rang", "donne"}
LEGAL_WORDS = {"sa", "sas", "sasu", "sarl", "snc", "sca", "france", "societe", "ste",
               "et", "de", "des", "du", "la", "le", "les", "d"}
# Words that never identify a company on their own.
IGNORE_WORDS = LEGAL_WORDS | FR_WORDS | {
    "what", "which", "company", "companies", "score", "scores", "rank", "ranked", "ranking",
    "classement", "the", "of", "is", "has", "give", "me", "does", "have",
    "quel", "quelle", "entreprise", "societe", "groupe", "laiterie", "fromagerie", "brasserie",
    "brasseries", "biscuiterie", "chocolaterie", "distillerie", "eaux", "boissons", "production",
    "industrie", "industries", "francaise", "sources", "source", "minerales", "naturelles"}

STRONG = r"\b(score|scores|scoring|classement|ranking|rang|rank|ranked|classe|classee)\b"
WEAK = (r"\b(top|meilleur|meilleure|meilleurs|meilleures|best|highest|premier|premiere|"
        r"premiers|first|prioritaire|prioritaires)\b")
TARGET = r"\b(entreprise|entreprises|societe|societes|company|companies|prospect|prospects|clients?)\b"

_df = None


def _norm(text):
    text = unicodedata.normalize("NFKD", str(text)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def _aliases(name):
    before = name.split("(")[0]
    out = {_norm(name), _norm(before)}
    out.update(_norm(m) for m in re.findall(r"\(([^)]+)\)", name))
    core = " ".join(w for w in _norm(before).split() if w not in LEGAL_WORDS)
    out.add(core)  # "LINDT ET SPRUNGLI" -> "lindt sprungli" (so "Lindt & Sprüngli" matches)
    return {a for a in out if len(a) >= 3}


def _load():
    global _df
    if _df is None:
        df = pd.read_csv(CSV_PATH, encoding="utf-8-sig", sep=None, engine="python")
        missing = [c for c in COLS.values() if c not in df.columns]
        if missing:
            raise ValueError(f"Missing columns in {CSV_PATH}: {missing}")
        df = df[df[COLS["score"]].notna()].copy()
        df["_score"] = pd.to_numeric(df[COLS["score"]], errors="coerce")
        df["_rank"] = pd.to_numeric(df[COLS["rank"]], errors="coerce")
        df = df.sort_values(["_rank", "_score"], ascending=[True, False], kind="stable").reset_index(drop=True)
        df["_name"] = df[COLS["name"]].astype(str)
        df["_key"] = df["_name"].map(_norm)
        df["_aliases"] = df["_name"].map(_aliases)
        _df = df
    return _df


def _lang(question):
    words = set(_norm(question).split())
    return "fr" if words & FR_WORDS or re.search(r"[éèàùçê]", question.lower()) else "en"


def _is_scoring(qn):
    qn = qn.replace("nutri score", "")  # Nutri-Score is a product label, not our score
    return bool(re.search(STRONG, qn) or re.search(r"\btop\s*\d+\b", qn)
                or (re.search(WEAK, qn) and re.search(TARGET, qn)))


def _find_company(qn, df):
    """Returns a row index, a list of row indexes (ambiguous), or None."""
    padded = f" {qn} "
    # 1) Full name or alias written in the question: keep the longest match.
    best, best_len = None, 0
    for i, aliases in enumerate(df["_aliases"]):
        for a in aliases:
            if f" {a} " in padded and len(a) > best_len:
                best, best_len = i, len(a)
    if best is not None:
        return best
    # 2) One distinctive word ("Lindt", "Sprungli", "Mondelez").
    words = [w for w in qn.split() if len(w) >= 4 and w not in IGNORE_WORDS]
    for w in sorted(words, key=len, reverse=True):
        hits = [i for i, k in enumerate(df["_key"]) if w in k.split()]
        if len(hits) == 1:
            return hits[0]
        if len(hits) > 1:
            return hits
    # 3) One word with a small typo ("Lindtt", "Mondeles").
    vocab = {}
    for i, k in enumerate(df["_key"]):
        for w in k.split():
            if len(w) >= 4 and w not in IGNORE_WORDS:
                vocab.setdefault(w, set()).add(i)
    for w in sorted((w for w in words if len(w) >= 5), key=len, reverse=True):
        m = difflib.get_close_matches(w, list(vocab), n=1, cutoff=0.85)
        if m:
            hits = sorted(vocab[m[0]])
            return hits[0] if len(hits) == 1 else hits
    # 4) Small typos: fuzzy match of 1- to 4-word chunks against the aliases.
    all_words = qn.split()
    chunks = {" ".join(all_words[i:i + n]) for n in range(1, 5) for i in range(len(all_words) - n + 1)}
    keys = {}
    for i, aliases in enumerate(df["_aliases"]):
        for a in aliases:
            keys.setdefault(a, set()).add(i)
    for c in sorted((c for c in chunks if len(c) >= 5 and c not in IGNORE_WORDS), key=len, reverse=True):
        m = difflib.get_close_matches(c, list(keys), n=1, cutoff=0.88)
        if m:
            hits = sorted(keys[m[0]])
            return hits[0] if len(hits) == 1 else hits
    return None


def _top_n(qn):
    m = re.search(r"\btop\s*(\d+)\b|\b(\d+)\s+(?:premier|premiere|meilleur|best|first|top|entreprise|compan)", qn)
    if m:
        return max(1, min(300, int(m.group(1) or m.group(2))))
    if re.search(r"\b(first|premier|premiere|numero 1|number one)\b", qn):
        return 1
    if re.search(r"\b(top|meilleur\w*|best|highest|classement|ranking|ranked|prioritaires?)\b", qn):
        return 5
    return None


def _fmt(x):
    x = float(x)
    return f"{x:.0f}" if x.is_integer() else f"{x:.1f}"


def _detail(row, lang):
    parts = []
    for key in ["fit", "size", "innovation", "opportunity", "accessibility"]:
        value = row[COLS[key]]
        if pd.notna(value):
            parts.append(f"{LABELS[lang][key]} {_fmt(value)}")
    return " + ".join(parts)


def _tier(rank, total, lang):
    pct = rank / total
    if pct <= 0.10:
        t, d = "A", "top 10 %"
    elif pct <= 0.35:
        t, d = "B", "top 35 %"
    else:
        t, d = "C", ("reste de la base" if lang == "fr" else "rest of the base")
    label = "Priorité" if lang == "fr" else "Priority"
    return f"{label} {t} ({d})"


def answer_scoring(question, refusal):
    """refusal = the exact refusal sentence used by ask_hy5.py."""
    qn = _norm(question)
    if not _is_scoring(qn):
        return None
    df = _load()
    lang = _lang(question)
    total = len(df)
    idx = _find_company(qn, df)

    if idx is None and "givaudan" in qn:
        return None  # "Givaudan CDP score" is a fact question for the RAG

    if isinstance(idx, list):
        names = "; ".join(df.iloc[i]["_name"] for i in idx[:8])
        text = (f"Plusieurs entreprises correspondent : {names}. Précisez le nom." if lang == "fr"
                else f"Several companies match: {names}. Please give the full name.")
        return text + "\n" + SOURCE_LINE

    if idx is not None:
        r = df.iloc[idx]
        detail = _detail(r, lang)
        detail = f" ({detail})" if detail else ""
        rank = int(r["_rank"])
        if lang == "fr":
            text = f"{r['_name']} a un score de {_fmt(r['_score'])}/100{detail}. Rang : {rank} sur {total}. {_tier(rank, total, lang)}."
        else:
            text = f"{r['_name']} has a score of {_fmt(r['_score'])}/100{detail}. Rank: {rank} of {total}. {_tier(rank, total, lang)}."
        return text + "\n" + SOURCE_LINE

    n = _top_n(qn)
    if n:
        lines = [f"{int(r['_rank'])}. {r['_name']} : {_fmt(r['_score'])}/100 [{_tier(int(r['_rank']), total, lang)}]" for _, r in df.head(n).iterrows()]
        head = (f"Top {n} des entreprises par score (sur {total}) :" if lang == "fr"
                else f"Top {n} companies by score (out of {total}):")
        return head + "\n" + "\n".join(lines) + "\n" + SOURCE_LINE

    # Scoring question about a company that is not in the CSV: refuse, never let the LLM guess.
    return refusal


if __name__ == "__main__":
    import sys
    print(answer_scoring(" ".join(sys.argv[1:]), refusal="REFUSAL") or "(not a scoring question)")
