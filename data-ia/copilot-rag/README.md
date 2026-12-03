# Copilot RAG Givaudan (livrable Data/IA)

Assistant local de questions-reponses sur Givaudan, plus un routeur de scoring des prospects.

## Architecture

- RAG local : llama3.2:3b (Ollama), embeddings bge-m3, base vectorielle Chroma.
- Les sources sont des fichiers Givaudan (resultats annuels 2025 publies le 2026-01-29) decoupes en passages.
- Le modele refuse de repondre hors des sources (questions hors perimetre refusees).
- score_router.py repond par du code (sans LLM) aux questions de score et de classement, depuis le CSV de scoring du site, et ajoute une priorite A/B/C.

## Fichiers

- ask_hy5.py : point d'entree (pose une question au copilot)
- score_router.py : scores et classement des prospects
- build_index4.py : construction de l'index Chroma
- test_copilot.py + gold_facts.csv : tests de 16 questions de reference
- data/ et DONNEES_*.txt : donnees sources

## Lancer

1. ollama pull llama3.2:3b et ollama pull bge-m3
2. python build_index4.py
3. python ask_hy5.py "Quel est le free cash flow 2025 ?"
4. Scoring : placer prospects_scores_site_sans_noms.csv dans ce dossier (non versionne, donnees d'entreprises), puis python ask_hy5.py "Top 5 des prospects"

## Resultats

- Test de 16 questions : 13 OK, 1 reponse partielle (marge EBITDA), 2 refus (croissance marches emergents/matures). Un refus vaut mieux qu'une hallucination.
- Correction de donnees : free cash flow 2025 = 1 053 M CHF et 2024 = 1 158 M CHF (source : communique officiel). Le CSV de depart contenait 1 263 et 1 389, ce qui etait faux.

## Limites connues

- Un modele 3B ne classe pas 299 lignes de facon fiable : le scoring est donc fait par code.
- Les priorites A/B/C sont relatives a la base (A = top 10 %, B = top 35 %).
- Le site ne contient qu'un seul signal d'opportunite sur 299 lignes : la plupart des Opportunite sont a 0.

Les scores par entreprise proviennent d'un fichier CSV externe, non versionne (donnees entreprises). Placez-le dans le dossier du copilote avant de poser des questions de score.
