# 0009. Déployer la démo : une image sur Render, PostgreSQL chez Neon, l'IA en cache

- Statut : proposée
- Date : 2026-11-30
- Décideurs : l'équipe (à valider par les tech-leads)

## Contexte

La semaine 2 demande un lien public, cliquable, qui marche sans l'équipe ni ses machines, de la démo du 3 décembre jusqu'au 31 décembre 2026. Budget : 0 €. Le projet est conteneurisé. Il faut placer trois briques : le front (React, Vite), l'API (Express) et les données (PostgreSQL, ADR 0002). Aucun secret dans l'image ni dans le dépôt. Pas de GPU gratuit : l'IA ne peut pas tourner en direct en production.

La démo locale reste `docker compose up` (ADR 0006), avec Ollama ou OpenRouter pour rédiger les fiches.

## Critères

Éliminatoires, vérifiés avant de comparer :

1. Gratuit, sans carte bancaire.
2. Construit depuis un `Dockerfile`, déployé à chaque push sur `main`.
3. Reste en ligne jusqu'au 31 décembre, sans expiration en cours de route.

Pondérés : effort de mise en place d'ici le 2 décembre (3), temps de réveil après inactivité (2), nombre de services à tenir (2), réversibilité vers un autre hébergeur (1), données dans l'Union européenne (1, les données sont fictives).

## Options

Relevé du 30 novembre 2026 sur les pages des offres : à revérifier le jour de la création des comptes.

1. **Une image sur Render (front servi par l'API), PostgreSQL chez Neon** : un seul service web gratuit construit depuis le `Dockerfile`, mis en veille après environ 15 minutes sans visite (réveil de 30 à 60 s). Neon gratuit, sans expiration, mis en veille lui aussi (réveil en moins d'une seconde). Une seule adresse, pas de CORS.
2. **Front statique sur Vercel ou Netlify, API sur Render, PostgreSQL chez Neon** : le front s'affiche tout de suite même quand l'API dort. Deux hébergeurs à configurer, et une réécriture de `/api` vers Render.
3. **PostgreSQL gratuit de Render** : écarté au critère 3, la base gratuite expire au bout d'environ 30 jours.
4. **Service `ia/` en direct sur un Space Hugging Face, avec OpenRouter** : régénération réelle des fiches. Écarté pour la démo : le cours écarte l'IA en direct et les API commerciales en production, et le quota gratuit peut s'épuiser pendant les tests du jury.

## Décision (proposée)

Option 1 : Render et Neon, avec les fiches IA servies depuis un cache.

## Stratégie de déploiement

- **Image** : `Dockerfile` à la racine, en deux étapes. La première construit l'API et le front ; la seconde ne garde que les dépendances de production, `api/dist` et `web/dist`, et tourne en utilisateur `node`. L'API lit le port dans `PORT` (fourni par Render) et sert le front quand `WEB_DIR` est défini : fichiers du build avec un cache long, `index.html` pour toute autre adresse (application monopage), erreur JSON 404 pour une route `/api` inconnue.
- **Déclenchement** : `render.yaml` décrit le service (Blueprint) : branche `main`, déploiement automatique à chaque push, contrôle de santé sur `/api/health`. `develop` passe dans `main` par pull request, CI verte.
- **Secrets** : seule `DATABASE_URL` (adresse « pooled » de Neon) est un secret. Elle est saisie dans la console Render, jamais dans le dépôt. En local, la CLI Neon l'écrit dans `.env`, ignoré par git et par Docker (comme `.env.local` et `.env.*.local`). Vérifié sur l'image : aucun `.env`, rien de sensible dans `docker history` (seules ressortent les clés GPG de l'image Node officielle).
- **Base** : projet Neon lié au dépôt (`neon.ts`, `.neon` ignoré par git), branche `production`, PostgreSQL 18. Schéma et données de `db/init/` chargés une fois, en une transaction. Le pilote reste `pg`, adapté à un serveur Node qui tourne en continu ; l'API journalise une connexion coupée par la mise en veille de Neon au lieu de s'arrêter. Le réseau de l'école bloque le port 5432 : le chargement s'est fait par le pilote WebSocket de Neon (port 443). Render n'a pas ce blocage.
- **IA** : pas de service IA en production (`IA_URL` absente). Les 15 fiches ont été rédigées à l'avance par le service `ia/` avec un modèle gratuit d'OpenRouter (`db/demo/generer.py`, cache `db/demo/fiches.json`, relu en pull request). `/api/ia` répond `state: desactive`, chaque fiche porte `source: cache` ou `direct` (`openapi.yaml`), le bouton de régénération affiche « Régénération désactivée (démo) ». Un bandeau « Version de démonstration » et la page `/a-propos` disent ce qui est simulé.
- **Vérification** : après chaque déploiement, `/api/health` répond `"status":"ok"`, puis le parcours de démo en navigation privée et sur téléphone en 4G, puis après une heure d'inactivité pour mesurer le réveil.
- **Retour arrière** : redéployer la version précédente depuis la console Render (Deploys, puis « Rollback »).

## Conséquences

- Positives : un seul service et une seule adresse ; aucun secret dans le dépôt ; la démo ne dépend ni d'une API d'IA ni d'un quota ; les fiches montrées sont celles relues.
- Négatives : le premier visiteur après une période sans visite attend 30 à 60 s. Il faut réveiller le service dix minutes avant la démo. La régénération des fiches n'est pas montrable en ligne : on la montre en local si besoin. La base Neon est aux États-Unis (`us-east-2`) : le service Render est placé à côté, dans la région Ohio, au prix de données hors de l'UE (fictives ici).
- À revoir si : une offre gratuite change ou expire avant le 31 décembre ; le réveil gêne le jury (passer à l'option 2) ; de vraies données client arrivent (base et service dans l'UE, IA en direct avec un contrat adapté).
