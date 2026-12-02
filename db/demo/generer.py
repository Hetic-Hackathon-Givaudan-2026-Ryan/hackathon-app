"""Génère toutes les données de démo à partir de db/demo/prospects.json.

1. Calcule le score de chaque prospect (règles du README) et son rang.
2. Fait rédiger « À retenir » et « Questions à poser » par le service IA
   (POST /fiche), donc par le LLM qu'il utilise : OpenRouter, Ollama…
3. Écrit db/init/004-prospects-seed.sql (base) et web/src/data/demo.json
   (mode mock du front) : les deux restent identiques.

Les fiches rédigées sont gardées dans db/demo/fiches.json, avec l'empreinte des
faits envoyés : une relance ne redemande que les fiches nouvelles ou dont les
faits ont changé (le quota gratuit est compté). --refaire les redemande toutes.

Lancement, pile `docker compose up` démarrée (le service ia a la clé et le modèle) :

    docker compose run --rm --no-deps -v "${PWD}:/w" -w /w -e IA_URL=http://ia:8000 ia python db/demo/generer.py

Sans dépendance : bibliothèque standard de Python uniquement.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from datetime import UTC, date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "db/demo/prospects.json"
CACHE = ROOT / "db/demo/fiches.json"
SQL = ROOT / "db/init/004-prospects-seed.sql"
MOCK = ROOT / "web/src/data/demo.json"

IA_URL = os.environ.get("IA_URL", "http://localhost:8000").rstrip("/")
IA_KEY = os.environ.get("IA_API_KEY") or os.environ.get("API_KEY") or "demo-cle-locale"
NO_HISTORY = "Aucun échange connu avec Givaudan."


# --- Score -----------------------------------------------------------------------


def score_of(p: dict, today: date) -> dict:
    fit, size, dyn = p["potential"]
    signals = p.get("signals", [])
    bonus = 3 if len(signals) >= 3 else 2 if len(signals) == 2 else 0
    opp = min(30, sum(s["points"] for s in signals) + bonus)
    acc = p["accessibility"]["value"]
    notes = [
        f"{s['note']} · il y a {(today - date.fromisoformat(s['date'])).days} jours · {s['points']} pts"
        for s in signals
    ]
    if bonus:
        notes.append(f"Convergence : {len(signals)} sources indépendantes · +{bonus} pts")
    sources = p["sources"]
    return {
        "total": fit + size + dyn + opp + acc,
        "trend": p.get("trend", 0),
        "rank": 0,
        "reliability": "élevée" if sources >= 5 else "moyenne" if sources >= 3 else "faible",
        "sources": sources,
        "axes": [
            {
                "label": "Potentiel",
                "value": fit + size + dyn,
                "max": 60,
                "items": [
                    {"label": "Adéquation avec l’offre Givaudan", "value": fit, "max": 35},
                    {"label": "Taille & solidité", "value": size, "max": 15},
                    {"label": "Dynamique d’innovation", "value": dyn, "max": 10},
                ],
            },
            {
                "label": "Opportunité",
                "value": opp,
                "max": 30,
                "items": [{"label": "Signaux (type × fraîcheur)", "value": opp, "max": 30}],
                "notes": notes,
            },
            {
                "label": "Accessibilité",
                "value": acc,
                "max": 10,
                "items": [{"label": "Interlocuteur et lien Givaudan", "value": acc, "max": 10}],
                "notes": [p["accessibility"]["note"]],
            },
        ],
    }


def slug(text: str) -> str:
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", ".", text.lower()).strip(".")


def phone(n: int) -> str:
    """Numéro fictif : la plage 01 99 00 00 00 à 01 99 00 99 99 est réservée par
    l'ARCEP aux œuvres de fiction, elle n'est attribuée à personne."""
    return f"+33 1 99 00 {n // 100 % 100:02d} {n % 100:02d}"


def build(p: dict, today: date, numero: int) -> dict:
    """Un prospect au format Prospect de web/src/types.ts, sans sa fiche.
    numero : rang du premier contact dans toute la démo, pour des numéros uniques."""
    website = p["id"].replace("-", "") + ".example"
    contacts = []
    for i, c in enumerate(p.get("contacts", [])):
        contact = {k: c[k] for k in ("name", "role", "since", "buyingRole", "why") if c.get(k)}
        contact["email"] = f"{slug(c['name'])}@{website}"
        contact["phone"] = phone(numero + i)
        if c.get("recommended"):
            contact["recommended"] = True
        contacts.append(contact)
    out = {
        "id": p["id"],
        "name": p["name"],
        "segment": p["segment"],
        "activity": p["activity"],
        "country": p["country"],
        "city": p["city"],
        "size": p["size"],
        "reach": p["reach"],
        "website": website,
        "why": p["why"],
        "score": score_of(p, today),
        "signals": [{k: s[k] for k in ("kind", "summary", "source", "date")} for s in p.get("signals", [])],
        "takeaways": [],
        "questions": [],
        "contacts": contacts,
        "history": p.get("history") or NO_HISTORY,
    }
    if p.get("revenue"):
        out["revenue"] = p["revenue"]
    return out


# --- Fiches, par le service IA ----------------------------------------------------


def facts_of(p: dict) -> dict:
    """Ce qu'on envoie à POST /fiche (ProspectFacts de ia/main.py)."""
    keys = ("name", "segment", "activity", "country", "city", "size", "revenue", "reach", "why", "signals")
    body = {k: p[k] for k in keys if k in p}
    body["contacts"] = [{k: c[k] for k in ("name", "role", "buyingRole", "why") if c.get(k)} for c in p["contacts"]]
    body["history"] = "" if p["history"] == NO_HISTORY else p["history"]
    return body


def fingerprint(facts: dict) -> str:
    return hashlib.sha256(json.dumps(facts, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def call(path: str, body: dict | None = None, timeout: float = 150) -> dict:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        IA_URL + path,
        data=data,
        headers={"Content-Type": "application/json", "X-API-Key": IA_KEY},
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def write_fiche(facts: dict) -> dict:
    """Une fiche ; deux essais si la réponse est non conforme (502)."""
    for attempt in range(2):
        try:
            return call("/fiche", facts)
        except urllib.error.HTTPError as e:
            detail = json.loads(e.read() or b"{}").get("detail", "")
            if e.code == 502 and attempt == 0:
                print(f"   réponse non conforme, nouvel essai ({detail})", flush=True)
                continue
            raise RuntimeError(f"{e.code} {detail}") from e
    raise RuntimeError("réponse non conforme")


# --- Écriture ---------------------------------------------------------------------


def q(value) -> str:
    """Littéral SQL."""
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def j(value) -> str:
    return q(json.dumps(value, ensure_ascii=False, separators=(",", ":"))) + "::jsonb"


def write_sql(prospects: list[dict], cache: dict, model_note: str) -> None:
    lines = [
        "-- Généré par db/demo/generer.py depuis db/demo/prospects.json : ne pas modifier à la main.",
        "-- Données de démo : 15 prospects fictifs, identiques à web/src/data/demo.json (mode mock).",
        "-- Entreprises, personnes, sources et signaux sont inventés. Les fiches « À retenir » et",
        f"-- « Questions à poser » sont toutes rédigées par le LLM du service ia/ ({model_note}),",
        "-- sans relecture : elles sont « à vérifier », comme dans l'interface.",
        "",
        "INSERT INTO prospects (id, name, segment, activity, country, city, size, revenue, reach, website, why, history, score_total, score_trend, score_reliability, score_sources, score_axes) VALUES",
    ]
    rows = []
    for p in prospects:
        s = p["score"]
        rows.append(
            "  ("
            + ", ".join(
                [
                    q(p["id"]),
                    q(p["name"]),
                    q(p["segment"]),
                    q(p["activity"]),
                    q(p["country"]),
                    q(p["city"]),
                    q(p["size"]),
                    q(p.get("revenue")),
                    q(p["reach"]),
                    q(p["website"]),
                    q(p["why"]),
                    q(p["history"]),
                    q(s["total"]),
                    q(s["trend"]),
                    q(s["reliability"]),
                    q(s["sources"]),
                    j(s["axes"]),
                ]
            )
            + ")"
        )
    lines.append(",\n".join(rows) + ";")

    signals = [
        f"  ({q(p['id'])}, {i}, {q(s['kind'])}, {q(s['summary'])}, {q(s['source'])}, {q(s['date'])})"
        for p in prospects
        for i, s in enumerate(p["signals"], 1)
    ]
    if signals:
        lines += [
            "",
            "INSERT INTO signals (prospect_id, position, kind, summary, source, date) VALUES",
            ",\n".join(signals) + ";",
        ]

    contacts = [
        f"  ({q(p['id'])}, {i}, {q(c['name'])}, {q(c['role'])}, {q(c.get('since'))}, {q(c['buyingRole'])}, "
        f"{q(c.get('why'))}, {q(c['email'])}, {q(c['phone'])}, {q(bool(c.get('recommended')))})"
        for p in prospects
        for i, c in enumerate(p["contacts"], 1)
    ]
    if contacts:
        lines += [
            "",
            "INSERT INTO contacts (prospect_id, position, name, role, since, buying_role, why, email, phone, recommended) VALUES",
            ",\n".join(contacts) + ";",
        ]

    fiches = [
        f"  ({q(p['id'])}, {j(cache[p['id']]['takeaways'])}, {j(cache[p['id']]['questions'])}, "
        f"{q(cache[p['id']]['model'])}, 'seed', {q(cache[p['id']]['generatedAt'])})"
        for p in prospects
        if p["id"] in cache
    ]
    if fiches:
        lines += [
            "",
            "INSERT INTO fiches (prospect_id, takeaways, questions, model, origin, created_at) VALUES",
            ",\n".join(fiches) + ";",
        ]
    SQL.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--refaire", action="store_true", help="redemander toutes les fiches au LLM")
    parser.add_argument("--sans-ia", action="store_true", help="ne rien demander au LLM (fiches du cache seulement)")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    source = json.loads(SOURCE.read_text(encoding="utf-8"))
    today = date.fromisoformat(source["today"])
    # Numéros de téléphone fictifs dans l'ordre du fichier source, à partir de 1
    debuts = [1]
    for p in source["prospects"]:
        debuts.append(debuts[-1] + len(p.get("contacts", [])))
    prospects = [build(p, today, n) for p, n in zip(source["prospects"], debuts, strict=False)]
    # Même rang que l'API : score décroissant, puis nom
    prospects.sort(key=lambda p: (-p["score"]["total"], p["name"]))
    for i, p in enumerate(prospects, 1):
        p["score"]["rank"] = i

    cache = json.loads(CACHE.read_text(encoding="utf-8")) if CACHE.exists() else {}
    cache = {k: v for k, v in cache.items() if k in {p["id"] for p in prospects}}

    todo = []
    for p in prospects:
        facts = facts_of(p)
        hit = cache.get(p["id"])
        if args.refaire or not hit or hit.get("facts") != fingerprint(facts):
            todo.append((p, facts))

    failed = []
    if todo and not args.sans_ia:
        try:
            health = call("/health", timeout=10)
        except (urllib.error.URLError, OSError) as e:
            print(f"Service IA injoignable sur {IA_URL} ({e}). Voir l'en-tête de ce script.")
            return 1
        print(f"Service IA : {health.get('provider', 'ollama')} · {health['model']} · {health['detail']}")
        if not health.get("model_ready"):
            print("Modèle pas prêt : réessayer dans un moment.")
            return 1
        print(f"{len(todo)} fiche(s) à rédiger, {len(prospects) - len(todo)} déjà en cache.")
        for n, (p, facts) in enumerate(todo, 1):
            start = time.monotonic()
            print(f"[{n}/{len(todo)}] {p['name']}…", flush=True)
            try:
                fiche = write_fiche(facts)
            except (RuntimeError, urllib.error.URLError, OSError) as e:
                print(f"   échec : {e}", flush=True)
                failed.append(p["name"])
                if "Quota" in str(e) or "quota" in str(e):
                    print("Quota atteint : on s'arrête là, relancer plus tard reprendra où on en est.")
                    break
                continue
            cache[p["id"]] = {
                "facts": fingerprint(facts),
                "model": fiche["model"],
                "generatedAt": datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
                "takeaways": fiche["takeaways"],
                "questions": fiche["questions"],
            }
            CACHE.write_text(json.dumps(cache, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
            print(f"   ok en {time.monotonic() - start:.0f} s", flush=True)

    for p in prospects:
        if p["id"] in cache:
            p["takeaways"] = cache[p["id"]]["takeaways"]
            p["questions"] = cache[p["id"]]["questions"]
            p["fiche"] = {
                "model": cache[p["id"]]["model"],
                "origin": "seed",
                "createdAt": cache[p["id"]]["generatedAt"],
            }

    models = sorted({v["model"] for v in cache.values()}) or ["aucun"]
    write_sql(prospects, cache, ", ".join(models))
    MOCK.write_text(json.dumps(prospects, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    missing = [p["name"] for p in prospects if p["id"] not in cache]
    print(f"Écrit : {SQL.relative_to(ROOT)} et {MOCK.relative_to(ROOT)}.")
    if missing:
        print(f"Sans fiche ({len(missing)}) : {', '.join(missing)}. Relancer le script pour les compléter.")
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
