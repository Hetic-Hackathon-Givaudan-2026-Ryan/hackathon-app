# Hackathon

Application de démonstration composée d’une interface web, d’une API Node.js,
d’une base PostgreSQL et d’un service IA Python indépendant.

**Version en ligne** : <https://copilote-910e9da8.sslip.io>, sur le VPS de
l’équipe (voir « Mettre en ligne sur un VPS » plus bas), jusqu’au 31 décembre 2026. C’est une version de démonstration. Le dépôt démarre avec un jeu
fictif ; la version en ligne montre les 15 entreprises réelles de l’équipe
Data (voir « Jeu de données de l’équipe Data »). Les fiches sont rédigées à
l’avance, et la régénération en direct est possible avec un modèle gratuit
d’OpenRouter (quota limité).

## Lancer la démo M2

Seul Docker Desktop est nécessaire (Node, Python et Ollama tournent dans des
conteneurs). Depuis la racine du dépôt :

```sh
docker compose up
```

Puis ouvrir <http://localhost:8080> : accueil, liste des prospects, fiche d’un
prospect. Sur une fiche, **Actualiser l’analyse** fait réécrire « À retenir » et
« Questions à poser » par le LLM local (20 à 50 s), puis l’enregistre en base.

- **Premier lancement** : Docker construit les images (api, web, ia), puis le
  service `ia` télécharge lui-même le modèle `qwen2.5:3b` (environ 2 Go) et le
  charge en mémoire, en réessayant tant qu’il le faut. Aucune commande à lancer.
  L’interface est utilisable tout de suite : les fiches pré-rédigées sont en
  base, et le bouton de régénération affiche « Modèle IA en téléchargement…
  45 % » jusqu’à ce que le modèle soit prêt.
- **Lancements suivants** : images et modèle sont réutilisés ; l’interface
  répond en une quinzaine de secondes.
- **Repartir de zéro** : `docker compose down -v` efface la base et le modèle
  téléchargé.
- **Autre port ou autre modèle** : `WEB_PORT=8081 docker compose up`,
  `OLLAMA_MODEL=qwen2.5:1.5b docker compose up`. Aucune autre variable n’est
  nécessaire : `compose.yaml` contient des valeurs de démo, pas de secret.
- **Rédiger avec OpenRouter plutôt qu’Ollama** (plus rapide, modèles gratuits
  avec quota) : copier `.env.example` en `.env` à la racine (jamais commité),
  y mettre la clé créée sur <https://openrouter.ai/keys> et un modèle gratuit
  choisi dans la liste de `python ia/scripts/modeles_gratuits.py`, puis
  `docker compose up -d --force-recreate ia api`. `GET /api/ia` indique le
  fournisseur et si la clé ou le modèle sont refusés. Le même réglage marche
  pour toute API compatible OpenAI (Groq, Mistral…).

| Service  | Rôle                                                        |
| -------- | ----------------------------------------------------------- |
| `web`    | Front React buildé, servi par nginx, `/api` vers l’API      |
| `api`    | API Express : prospects, régénération des fiches (`/api`)   |
| `db`     | PostgreSQL 17, schéma et données de démo de `db/init/`      |
| `ia`     | Service FastAPI : télécharge le modèle, rédige les fiches   |
| `ollama` | LLM local (modèles dans le volume `ollama-models`)          |
| `dev`    | Poste de travail du Dev Container (profil `dev`, hors démo) |

Choix et limites : [ADR 0006](docs/adr/0006-compose-demo.md).

## Jeu de données de l’équipe Data

La version en ligne affiche 15 entreprises françaises réelles, choisies et
documentées par l’équipe Data à partir de sources publiques (presse, sites,
INSEE, BODACC). Le score y est calculé sur 5 critères : Potentiel /30,
Timing /25, Dynamique /20, Faisabilité /15, Budget /10 ; les paliers
« à prioriser » (65 et plus) et « à suivre » (55 à 64) sont calés sur ce
barème, où les meilleurs prospects plafonnent vers 70. Les interlocuteurs
sont des rôles à cibler (« Nom à identifier »), avec les contacts généraux
publics des entreprises.

Ce jeu n’est pas encore dans `db/init` : il est chargé à part, en deux temps.

1. L’export SQL de l’équipe Data (`neon_v2.sql`, transmis en privé) : les
   prospects, signaux, interlocuteurs et fiches.
2. `db/equipe-data/enrichir.mjs` lit le schéma `data_givaudan` de la branche
   Neon « data », où l’équipe Data tient son classeur, et écrit un SQL qui
   ajoute les liens des sources, le nom légal et les marques, le type de projet,
   l’alerte budget et les zones d’ombre :

   ```sh
   SOURCE_URL=<DATA_BRANCHE_URL de .env.data.local> node db/equipe-data/enrichir.mjs > enrichir.sql
   psql "<base cible>" -v ON_ERROR_STOP=1 -f enrichir.sql
   ```

   Le SQL ajoute lui-même les colonnes manquantes : il se rejoue sur une base
   créée avant ces colonnes (VPS, branche Neon).

Le front reconnaît le jeu chargé (sites en `.example` ou non) et adapte ses
bandeaux et la page « À propos ».

## Ce qui est simulé (jeu fictif du dépôt)

La démo montre le parcours complet, mais plusieurs briques sont fictives ou
simplifiées :

- **Prospects** : les 15 entreprises, leurs interlocuteurs, adresses e-mail
  (`.example`), numéros de téléphone et sites sont inventés. Les numéros sont
  dans la plage `+33 1 99 00 xx xx`, réservée par l’ARCEP aux œuvres de
  fiction : « Appeler » ne joint personne. Ils sont décrits dans
  `db/demo/prospects.json` ; `db/demo/generer.py` en tire le seed de la base
  (`db/init/004-prospects-seed.sql`) et les données du mode mock
  (`web/src/data/demo.json`), toujours identiques.
- **Signaux** : lancements, recrutements, levées de fonds… et leurs sources
  (presse, LinkedIn) sont une synthèse rédigée pour la démo, non vérifiée : aucun
  article ni offre d’emploi réel n’est lu.
- **Score** : illustratif, calculé par règles (Potentiel /60, Opportunité /30,
  Accessibilité /10) et figé dans le seed, comme sa tendance. Aucun modèle de
  scoring n’est entraîné.
- **Fiches « À retenir » / « Questions à poser »** : toutes pré-rédigées par
  le LLM du service `ia/` (le modèle est indiqué sur chaque fiche et dans
  `db/demo/fiches.json`) à partir des faits du prospect, sans relecture. Elles
  peuvent contenir des approximations : l’interface les marque « à vérifier ».
  La régénération, elle, appelle vraiment le LLM.
- **Utilisateur** : « Anne Marie Lefèvre » est fixe. Pas de connexion, pas de
  droits, pas de CRM réel.
- **Boutons sans effet réel** : « Planifier un échange » et « Signaler »
  affichent seulement un message ; la page Rendez-vous est vide (pas d’agenda
  branché) ; « Contacter » ouvre un e-mail vers une adresse fictive.
- **Date du jour** : la démo se croit le 1er décembre 2026, date du calcul des
  scores de l’équipe Data, pour que les « il y a N jours » restent stables.
- **Version en ligne** : les fiches affichées sont celles du cache. Si le
  service IA est branché (`IA_URL`), « Actualiser l’analyse » les réécrit en
  direct par OpenRouter, avec repli sur le cache en cas d’échec ; sinon le
  bouton affiche « Régénération désactivée (démo) ». Un bandeau et la page
  « À propos » le rappellent.

### Régénérer toutes les données de démo

Modifier `db/demo/prospects.json` (entreprises, signaux, interlocuteurs, notes
du score), puis, la pile `docker compose up` démarrée :

```sh
docker compose run --rm --no-deps -v "${PWD}:/w" -w /w -e IA_URL=http://ia:8000 ia python db/demo/generer.py
```

Le script recalcule les scores, fait rédiger les fiches par le service IA (avec
OpenRouter si `.env` le règle, voir plus haut) et réécrit le seed et
`web/src/data/demo.json`. Les fiches déjà rédigées sont gardées dans
`db/demo/fiches.json` : une relance ne redemande que les prospects modifiés
(`--refaire` pour tout redemander). Pour charger le nouveau seed sans effacer la
base : `docker compose exec db psql -U app -d app -c "TRUNCATE prospects CASCADE" -f /docker-entrypoint-initdb.d/004-prospects-seed.sql`.

## Mettre en ligne sur un VPS

Choix : [ADR 0009](docs/adr/0009-deploiement.md), mise à jour du 1er décembre.
La même image que sur Render (`Dockerfile` à la racine), avec sa propre base
PostgreSQL chargée depuis `db/init`, derrière le nginx de la machine. Pas de
mise en veille ni de quota d'heures. Fichiers : `deploy/vps/`.

1. **Code** : `git clone` du dépôt dans `/opt/hackathon-givaudan`, branche
   `main`.
2. **Secrets** : copier `deploy/vps/.env.example` en `deploy/vps/.env`
   (`chmod 600`, jamais commité) et remplir `POSTGRES_PASSWORD`
   (`openssl rand -hex 24`).
3. **Lancer** : `docker compose -f deploy/vps/compose.yaml --env-file deploy/vps/.env up -d --build`.
   Le site écoute sur `127.0.0.1:3040`. Pour la régénération en direct, deux
   possibilités : le service IA hébergé sur Render (`IA_URL` = son adresse,
   `IA_API_KEY` = sa clé `API_KEY`), choix de la version en ligne ; ou le
   service IA sur le VPS, avec `--profile ia`, `IA_URL=http://ia:8000`,
   `IA_API_KEY` et `LLM_API_KEY`. Sans `IA_URL`, la régénération est désactivée.
4. **nginx et HTTPS** : copier `deploy/vps/nginx.conf` dans
   `/etc/nginx/sites-available/`, le lier dans `sites-enabled`, `nginx -t`,
   `systemctl reload nginx`, puis
   `certbot --nginx -d copilote-910e9da8.sslip.io --redirect`. Une adresse
   sslip.io pointe vers l'IP qu'elle contient, ici en hexadécimal
   (`910e9da8` = 145.14.157.168) : pas de DNS à configurer.
5. **Mettre à jour** : automatique. Après chaque fusion dans `main`, CI verte,
   le job `deployer` de `.github/workflows/ci.yml` se connecte au VPS avec une
   clé dédiée (secret GitHub `VPS_SSH_KEY`). Sur le VPS, cette clé ne peut
   lancer qu'une commande, forcée dans `authorized_keys` : `git merge --ff-only`
   de `origin/main`, puis `deploy/vps/deployer.sh`, qui reconstruit le site et
   attend que `/api/health` réponde. À la main, c'est la même chose : `git pull`
   dans `/opt/hackathon-givaudan`, puis `sh deploy/vps/deployer.sh`. Les données
   de la base restent (volume `db-data`) ; `db/init` n'est rejoué que sur une
   base vide.

## Mettre en ligne (Render + Neon)

Depuis le 2 décembre, le site Render (`hackathon-givaudan`) est suspendu : la
version en ligne est celle du VPS. Seul le service IA (`hackathon-givaudan-ia`)
tourne encore sur Render, gardé éveillé par UptimeRobot sur `/health`, et le
site du VPS l’appelle. Les étapes ci-dessous restent valables pour relancer le
site sur Render (« Resume » dans sa console).

Choix et limites : [ADR 0009](docs/adr/0009-deploiement.md). Une seule image
(`Dockerfile` à la racine) : l’API Express sert aussi le front construit. La
base est chez Neon ; il n’y a pas de service IA en ligne, les fiches viennent
du cache (`db/demo/fiches.json`, chargé avec le seed).

1. **Neon** : `neon login`, `neon link` (projet Neon de l’équipe), puis
   `neon deploy`, qui applique `neon.ts`. Les adresses arrivent dans
   `.env`, jamais commité : `DATABASE_URL` (« pooled », pour l’application) et
   `DATABASE_URL_UNPOOLED` (directe, pour charger le schéma).
2. **Schéma et données**, une seule fois, avec l’adresse directe :
   `psql "$DATABASE_URL_UNPOOLED" -1 -f db/init/001-schema.sql -f db/init/002-seed.sql -f db/init/003-prospects.sql -f db/init/004-prospects-seed.sql`.
   Si le réseau bloque le port 5432 (cas du réseau de l’école), passer par le
   pilote WebSocket de Neon (port 443), comme décrit dans l’ADR 0009.
3. **Render** : New, Blueprint, choisir ce dépôt : `render.yaml` décrit le
   site (`hackathon-givaudan`, contrôle de santé `/api/health`) et le service
   IA (`hackathon-givaudan-ia`, dossier `ia/`, contrôle `/health`), tous deux
   sur la branche `main`. Saisir, sans guillemets, `DATABASE_URL` (l’adresse
   « pooled » de Neon), `LLM_API_KEY` (clé OpenRouter) et `IA_URL` (adresse
   du service IA). La clé partagée entre les deux services est générée par
   Render.
4. **Vérifier** : `/api/health` répond `"status":"ok"`, puis le parcours de
   démo en navigation privée. Le service gratuit s’endort après un quart
   d’heure sans visite : le réveiller dix minutes avant une démo.

Tester l’image de production en local, contre la base de `docker compose up` :

```sh
docker build -t app-prod .
docker run --rm -p 8090:3000 --network hackathon_default -e DATABASE_URL=postgres://app:app@db:5432/app app-prod
```

## Prérequis

- Docker Desktop installé et démarré.
- Visual Studio Code avec l’extension **Dev Containers**.
- Git et un accès au dépôt.
- (Optionnel, pour le service IA) Python 3.10+, Ollama et le modèle `llama3.2:1b`,
  ou un fournisseur compatible avec l’API OpenAI configuré dans `api/.env`.

Node.js et le client PostgreSQL sont installés dans le conteneur de développement.
Il n’est donc pas nécessaire de les installer sur la machine hôte pour développer
l’application principale.

## Démarrer l’environnement

1. Cloner le dépôt et l’ouvrir dans Visual Studio Code.
2. Exécuter **Dev Containers: Reopen in Container** depuis la palette de commandes.
   Au premier lancement, VS Code construit le conteneur et installe les dépendances
   npm. Le fichier `api/.env` est créé à partir de `api/.env.example` s’il n’existe
   pas déjà.
3. Dans un terminal du conteneur, démarrer l’API :

   ```sh
   npm run dev --workspace=api
   ```

4. Dans un autre terminal du conteneur, démarrer le site web :

   ```sh
   npm run dev --workspace=web
   ```

5. Ouvrir l’adresse Vite affichée dans le terminal, généralement
   <http://localhost:5173>.

La base PostgreSQL démarre avec Docker Compose. Les scripts SQL de `db/init/`
créent le schéma et insèrent des données de démonstration au premier démarrage
de la base (volume Docker `db-data`). L’interface envoie ses requêtes à l’API via
le proxy Vite `/api`. Pour travailler sans API ni base, `npm run dev:mock
--workspace=web` affiche les données mockées de `web/src/data/mock.ts`.

| Service       | Adresse / port                 | Remarques                                                          |
| ------------- | ------------------------------ | ------------------------------------------------------------------ |
| Interface web | <http://localhost:5173>        | Serveur Vite de développement                                      |
| API           | <http://localhost:3000>        | `/api/health`, `/api/prospects`, `/api/questions` (`openapi.yaml`) |
| PostgreSQL    | `localhost:5432` depuis l’hôte | Base `app`, utilisateur `app`                                      |

### Configuration de l’API et de l’IA

La configuration locale se trouve dans `api/.env` (non versionné). Le fichier
`api/.env.example` est copié automatiquement à la création du conteneur. Vérifier
les variables `DATABASE_URL`, `AI_BASE_URL`, `AI_MODEL` et `AI_API_KEY` selon
l’environnement IA choisi. Pour Ollama installé sur la machine hôte, l’exemple
utilise `host.docker.internal`; la base est joignable depuis le conteneur sous le
nom `db`.

Le dossier `ia/` contient un service FastAPI séparé. La démo le lance en
conteneur, avec Ollama (`docker compose up -d ia` le démarre aussi depuis le
Dev Container ; mettre alors `IA_URL=http://ia:8000` dans `api/.env`). Pour le
lancer plutôt sur la machine hôte, créer son environnement et son fichier de
configuration :

```sh
python -m venv ia/.venv
source ia/.venv/bin/activate
pip install -r ia/requirements.txt
cp ia/.env.example ia/.env
```

Renseigner `API_KEY` dans `ia/.env`, démarrer Ollama et récupérer le modèle
configuré dans `MODEL`, puis lancer le serveur depuis la racine du dépôt :

```sh
uvicorn main:app --reload --env-file ia/.env --app-dir ia --port 8000
```

La documentation interactive FastAPI est alors disponible à
<http://localhost:8000/docs>. Les requêtes à `POST /answer` et `POST /fiche`
doivent fournir l’en-tête `X-API-Key`. Ce service IA est distinct de l’intégration compatible
OpenAI utilisée par l’API Node.js.

## Développement et vérifications

Depuis la racine du dépôt, dans le conteneur :

```sh
npm run lint
npm run format:check
npm run build --workspace=api
npm run build --workspace=web
```

Pour appliquer le formatage :

```sh
npm run format
```

ESLint contrôle JavaScript et TypeScript. Prettier applique le formatage commun
(configuration dans `.prettierrc.json`). Le hook pre-commit exécute les
vérifications prévues par Husky/lint-staged.

## Conventions de nommage

- **Fichiers et dossiers** : noms minuscules ; utiliser des noms explicites
  (ex. `main.ts`, `init/`).
- **TypeScript / JavaScript** : `camelCase` pour variables et fonctions,
  `PascalCase` pour types et classes, `UPPER_SNAKE_CASE` pour les variables
  d’environnement.
- **Python** : `snake_case` pour modules, fonctions et variables ; `PascalCase`
  pour les classes ; `UPPER_SNAKE_CASE` pour les constantes et variables
  d’environnement.
- **SQL** : `snake_case` pour tables et colonnes (ex. `created_at`).
- Conserver les changements de formatage automatiques et lancer les vérifications
  avant d’ouvrir une pull request.

## Structure du dépôt

```text
api/       API Express en TypeScript
web/       Interface web React + TypeScript servie par Vite
ia/        Service FastAPI Python indépendant
db/init/   Schéma et données SQL initiales de PostgreSQL
.devcontainer/  Configuration de l’environnement VS Code / Docker
compose.yaml    Démo complète (`docker compose up`) et poste de développement
```
