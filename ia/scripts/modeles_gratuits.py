"""Liste les modèles gratuits d'OpenRouter, pour choisir LLM_MODEL.

    python ia/scripts/modeles_gratuits.py

Sans clé ni dépendance : la liste des modèles d'OpenRouter est publique.
Colonne « schéma » : le modèle accepte une sortie JSON imposée (structured
outputs), le mode le plus fiable pour les fiches. Les autres marchent aussi,
le service passe alors en JSON libre et le filtre trie derrière.
"""

import json
import sys
import urllib.request

URL = "https://openrouter.ai/api/v1/models"


def writes_text(m: dict) -> bool:
    return "text" in ((m.get("architecture") or {}).get("output_modalities") or ["text"])


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")  # console Windows
    req = urllib.request.Request(URL, headers={"User-Agent": "modeles-gratuits"})
    with urllib.request.urlopen(req, timeout=20) as r:
        models = json.load(r)["data"]
    free = [
        m for m in models
        if writes_text(m)
        and (
            m["id"].endswith(":free")
            or all(str(v) in ("0", "0.0") for v in (m.get("pricing") or {"x": "1"}).values())
        )
    ]
    free.sort(key=lambda m: (-("structured_outputs" in (m.get("supported_parameters") or [])), m["id"]))
    print(f"{'modèle':58} {'contexte':>9}  schéma")
    for m in free:
        schema = "oui" if "structured_outputs" in (m.get("supported_parameters") or []) else "non"
        print(f"{m['id']:58} {m.get('context_length') or 0:>9}  {schema}")
    print(f"\n{len(free)} modèles gratuits. À mettre dans .env : LLM_MODEL=<modèle>")


if __name__ == "__main__":
    main()
