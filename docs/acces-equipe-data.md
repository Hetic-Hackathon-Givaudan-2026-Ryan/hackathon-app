# Accès de l’équipe Data

Ce guide ne contient aucun secret. Les adresses de connexion et la clé du
service IA sont dans le fichier `.env.data.local`, à transmettre en privé
(message direct, jamais sur un canal public ni dans le dépôt).

## Ce que contient `.env.data.local`

| Variable                | À quoi elle sert                              | Droits                              |
| ----------------------- | --------------------------------------------- | ----------------------------------- |
| `DATA_PROD_LECTURE_URL` | Base Neon de la démo en ligne (production)    | Lecture seule (rôle `data_lecture`) |
| `DATA_BRANCHE_URL`      | Branche Neon « data », copie de la production | Lecture et écriture libres          |
| `IA_URL`                | Service IA en ligne (FastAPI, sur Render)     | Appels avec la clé                  |
| `IA_API_KEY`            | Clé à envoyer dans l’en-tête `X-API-Key`      | Même clé que le site                |

Les tests et les essais de chargement se font sur la branche « data » ; la
production n’est modifiée que par l’équipe tech, après vérification.

## Base Neon (PostgreSQL)

Depuis un outil SQL (DBeaver, pgAdmin, `psql`), coller l’URL comme chaîne de
connexion. Exemple avec `psql` :

```sh
psql "$DATA_BRANCHE_URL" -c "select name, score_total from prospects order by score_total desc"
```

Tables : `prospects` (dont `score_axes`, le détail du score en JSON),
`signals`, `contacts`, `fiches` (« À retenir » et « Questions à poser »). Le
schéma est dans `db/init/003-prospects.sql`, le format attendu par le front
dans `web/src/types.ts`.

Certains réseaux (écoles, entreprises) bloquent le port 5432 : passer alors par
un partage de connexion, ou par l’éditeur SQL de la console Neon.

## Service IA

La documentation interactive est sur `$IA_URL/docs` : bouton « Authorize »,
coller la clé, puis « Try it out » sur une route.

| Route          | Rôle                                                                           | Clé |
| -------------- | ------------------------------------------------------------------------------ | --- |
| `GET /health`  | Le service répond, et dit si le modèle est prêt                                | Non |
| `POST /answer` | Répond à une question libre : `{"question": "…"}`                              | Oui |
| `POST /fiche`  | Rédige « À retenir » et « Questions à poser » à partir des faits d’un prospect | Oui |

```sh
curl -s "$IA_URL/health"
curl -s -X POST "$IA_URL/answer" \
  -H "X-API-Key: $IA_API_KEY" -H "Content-Type: application/json" \
  -d '{"question": "Quelles tendances aromatiques dans les boissons sans alcool ?"}'
```

Le service dort après 15 minutes sans appel (offre gratuite de Render) : la
première réponse peut prendre une à deux minutes. Le modèle est gratuit chez
OpenRouter, avec un quota limité : éviter les appels en boucle.

## Règles

- Ne jamais publier ces URL ni la clé (Discord public, dépôt, captures).
- Pas de données personnelles dans la base : le site est public. Les
  interlocuteurs restent des rôles à cibler, avec les contacts généraux des
  entreprises.
- Un changement de schéma (nouvelle colonne, nouvelle valeur autorisée) passe
  par l’équipe tech : il doit aussi être reporté dans `db/init`, `openapi.yaml`
  et le front.
