"""Petit utilitaire commun : appels Ollama avec des messages d'erreur clairs."""
import sys
import requests

BASE = "http://localhost:11434"
MODELE_REPONSE = "llama3.2:3b"
MODELE_EMBED = "bge-m3"

def appel(chemin, charge, timeout=120):
    try:
        r = requests.post(BASE + chemin, json=charge, timeout=timeout)
    except requests.exceptions.ConnectionError:
        sys.exit("ERREUR : Ollama ne répond pas sur localhost:11434.\n"
                 "  -> Ouvre l'application Ollama (ou lance 'ollama serve' dans un autre terminal),\n"
                 "  -> vérifie avec 'ollama list', puis relance ce script.")
    except requests.exceptions.Timeout:
        sys.exit("ERREUR : Ollama met trop de temps. Le premier appel charge le modèle en mémoire (lent sur CPU).\n"
                 "  -> lance d'abord 'python warmup.py', puis relance.")
    if r.status_code != 200:
        try:
            msg = r.json().get("error", r.text)
        except Exception:
            msg = r.text
        if "not found" in msg.lower():
            sys.exit(f"ERREUR : modèle absent ({msg}).\n  -> ollama pull {charge.get('model', MODELE_REPONSE)}")
        sys.exit(f"ERREUR Ollama (HTTP {r.status_code}) : {msg}")
    return r.json()

def embed(texte):
    # API actuelle : /api/embed (champ "input", réponse "embeddings")
    return appel("/api/embed", {"model": MODELE_EMBED, "input": texte})["embeddings"][0]

def generer(prompt, num_ctx=4096):
    # num_ctx explicite : sinon le contexte dépend de la version d'Ollama (2048 sur d'anciennes versions) et le prompt peut être tronqué en silence
    return appel("/api/generate", {"model": MODELE_REPONSE, "prompt": prompt, "stream": False, "keep_alive": "30m",
                                   "options": {"num_ctx": num_ctx, "temperature": 0}}, timeout=900)["response"].strip()
