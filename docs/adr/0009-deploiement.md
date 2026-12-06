# 0009. Déployer la démo : d'abord Render et Neon, puis notre VPS, l'IA en cache

- Statut : acceptée (mises à jour des 2 et 6 décembre)
- Date : 2026-11-30, mises à jour les 1er, 2 et 6 décembre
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
4. **IA en direct seulement (service `ia/` avec OpenRouter, sans cache)** : écarté. Le cours écarte l'IA en direct comme base de la démo, et le quota gratuit peut s'épuiser pendant les tests du jury.
5. **Cache par défaut, plus régénération en direct en option** : le service `ia/` tourne en second service gratuit sur Render, branché sur un modèle gratuit d'OpenRouter. Les fiches affichées restent celles du cache ; « Régénérer avec l'IA » appelle le service, avec repli sur la fiche du cache en cas d'échec ou de quota épuisé.

## Décision (proposée)

Options 1 et 5 : Render et Neon, fiches IA servies depuis un cache, et régénération en direct par OpenRouter en option.

## Stratégie de déploiement

- **Image** : `Dockerfile` à la racine, en deux étapes. La première construit l'API et le front ; la seconde ne garde que les dépendances de production, `api/dist` et `web/dist`, et tourne en utilisateur `node`. L'API lit le port dans `PORT` (fourni par Render) et sert le front quand `WEB_DIR` est défini : fichiers du build avec un cache long, `index.html` pour toute autre adresse (application monopage), erreur JSON 404 pour une route `/api` inconnue.
- **Déclenchement** : `render.yaml` décrit le service (Blueprint) : branche `main`, déploiement automatique à chaque push, contrôle de santé sur `/api/health`. `develop` passe dans `main` par pull request, CI verte.
- **Secrets** : seule `DATABASE_URL` (adresse « pooled » de Neon) est un secret. Elle est saisie dans la console Render, jamais dans le dépôt. En local, la CLI Neon l'écrit dans `.env`, ignoré par git et par Docker (comme `.env.local` et `.env.*.local`). Vérifié sur l'image : aucun `.env`, rien de sensible dans `docker history` (seules ressortent les clés GPG de l'image Node officielle).
- **Base** : projet Neon lié au dépôt (`neon.ts`, `.neon` ignoré par git), branche `production`, PostgreSQL 18. Schéma et données de `db/init/` chargés une fois, en une transaction. Le pilote reste `pg`, adapté à un serveur Node qui tourne en continu ; l'API journalise une connexion coupée par la mise en veille de Neon au lieu de s'arrêter. Le réseau de l'école bloque le port 5432 : le chargement s'est fait par le pilote WebSocket de Neon (port 443). Render n'a pas ce blocage.
- **IA, cache** : les 15 fiches ont été rédigées à l'avance par le service `ia/` avec un modèle gratuit d'OpenRouter (`db/demo/generer.py`, cache `db/demo/fiches.json`, relu en pull request). Chaque fiche porte `source: cache` ou `direct` (`openapi.yaml`). Un bandeau « Version de démonstration » et la page `/a-propos` disent ce qui est simulé.
- **IA, en direct (option)** : second service Render, `hackathon-givaudan-ia` (`ia/Dockerfile`, utilisateur non root, port lu dans `PORT`, contrôle `/health`), configuré par `LLM_PROVIDER=openai`, `LLM_BASE_URL`, `MODEL` et `LLM_API_KEY` (secret saisi dans Render). Le site l'appelle par `IA_URL`, avec une clé partagée (`API_KEY` générée par Render, reprise en `IA_API_KEY`). Sans `IA_URL`, `/api/ia` répond `state: desactive` et le bouton affiche « Régénération désactivée (démo) » : on peut couper l'IA en direct sans redéployer le code. Une fiche régénérée remplace celle du cache pour tous les visiteurs ; recharger le seed rend la fiche du cache.
- **Vérification** : après chaque déploiement, `/api/health` répond `"status":"ok"`, puis le parcours de démo en navigation privée et sur téléphone en 4G, puis après une heure d'inactivité pour mesurer le réveil.
- **Retour arrière** : redéployer la version précédente depuis la console Render (Deploys, puis « Rollback »).

## Conséquences

- Positives : une seule adresse ; aucun secret dans le dépôt ; le parcours de démo ne dépend ni d'une API d'IA ni d'un quota, et l'IA en direct reste montrable.
- Négatives : le premier visiteur après une période sans visite attend 30 à 60 s. Il faut réveiller le service dix minutes avant la démo. La première régénération peut prendre une à deux minutes (réveil du service IA, puis rédaction), et le quota gratuit d'OpenRouter (environ 50 requêtes par jour) peut s'épuiser : la fiche du cache reste alors affichée, avec un message. Les modèles « :free » d'OpenRouter changent souvent. La base Neon est aux États-Unis (`us-east-2`) : le service Render est placé à côté, dans la région Ohio, au prix de données hors de l'UE (fictives ici).
- À revoir si : une offre gratuite change ou expire avant le 31 décembre ; le réveil gêne le jury (passer à l'option 2) ; de vraies données client arrivent (base et service dans l'UE, IA en direct avec un contrat adapté).

## Mise à jour du 1er décembre 2026 : un VPS

Constats sur Render : un réveil de plus de 2 minutes le 1er décembre (site injoignable pendant ce temps), et un quota de 750 heures gratuites par mois pour tout le compte. Le site gardé éveillé par un ping (UptimeRobot, toutes les 10 minutes) en consomme environ 744 en décembre : le service IA ne peut presque plus se réveiller sans risquer la suspension des deux services avant le 31 décembre.

Option ajoutée : **6. Un VPS de l'équipe** (8 cœurs, 31 Go, Docker, nginx et certbot déjà en place pour d'autres projets). La même image que sur Render, sa propre base PostgreSQL 17 (`db/init`), le site en écoute locale derrière nginx, HTTPS par Let's Encrypt sur une adresse sslip.io (`copilote-910e9da8.sslip.io`, l'IP en hexadécimal ; pas de DNS à gérer). Toujours éveillé, sans quota d'heures ; le service IA peut tourner en continu (profil `ia`), seul reste le quota d'OpenRouter.

Contreparties : la machine est à notre charge (pas de redémarrage géré par un hébergeur, d'où `restart: unless-stopped` et la surveillance UptimeRobot) ; pas de déploiement automatique à chaque push pour l'instant (mise à jour à la main, `deploy/vps/` et README) ; l'adresse contient l'IP du serveur, même écrite en hexadécimal (un nom à nous, DuckDNS ou un domaine, la remplacerait sans autre changement).

Écart au critère 1 (gratuit) : le VPS n'est pas une offre gratuite. C'est une machine payante, déjà en service pour d'autres projets de l'équipe : le projet n'ajoute pas de dépense, mais le critère « 0 € » n'est pas respecté au sens strict. Une architecture entièrement gratuite (front statique sur Netlify, API sur Koyeb ou Render, base chez Neon) n'a pas été comparée ; la rétrospective collaboration revient sur ce choix.

Décision (proposée) : le VPS devient la version en ligne principale ; Render reste en secours jusqu'à la démo, avec la régénération en direct coupée (`IA_URL` retiré) pour préserver les heures.

## Mise à jour du 2 décembre 2026 : le VPS seul, l'IA reste sur Render

Décision (acceptée) : le VPS est la version en ligne, <https://copilote-910e9da8.sslip.io>, avec le jeu de données de l'équipe Data. Le site Render (`hackathon-givaudan`) est suspendu, pas supprimé : « Resume » dans sa console le relance si le VPS tombe, avec le jeu fictif de Neon.

Le service IA reste sur Render (`hackathon-givaudan-ia`) : le site du VPS l'appelle par `IA_URL` (son adresse publique) et `IA_API_KEY` (sa clé `API_KEY`), saisies dans `deploy/vps/.env`. UptimeRobot pingue désormais son `/health` à la place du site : les 750 heures gratuites ne servent plus qu'à lui, ce qui suffit jusqu'au 31 décembre. Le profil `ia` du VPS reste possible si Render venait à manquer.

Conséquence : une régénération dépend de Render (réveil si UptimeRobot s'arrête) et du quota d'OpenRouter ; en cas d'échec, la fiche déjà en base reste affichée.

## Mise à jour du 6 décembre 2026 : déploiement automatique du VPS

Le VPS se mettait à jour à la main, alors que le déploiement doit partir de `main`. Le job `deployer` de la CI (`.github/workflows/ci.yml`) s'en charge désormais : il ne tourne que sur un push dans `main` (donc après une pull request fusionnée) et seulement si les jobs `qualite` et `python` sont verts.

- **Déclenchement** : push sur `main`, CI verte ; un seul déploiement à la fois.
- **Secret** : une clé SSH dédiée, dans le secret GitHub `VPS_SSH_KEY`. Sur le VPS, `authorized_keys` lui force une seule commande : avancer `main` (`git merge --ff-only`), puis `deploy/vps/deployer.sh`, qui reconstruit l'image et attend `/api/health`. Pas de terminal ni de redirection de port. La clé publique du serveur est figée dans le job.
- **Vérification** : le job échoue si `/api/health` ne répond pas sur le VPS, puis sur le lien public.
- **Retour arrière** : revenir sur le commit fautif par une pull request (`git revert`) ; la fusion dans `main` redéploie. En urgence, à la main sur le VPS : `git checkout <commit>` puis `sh deploy/vps/deployer.sh`.

Le service IA sur Render se déploie toujours seul depuis `main` (`render.yaml`, `autoDeploy`).
