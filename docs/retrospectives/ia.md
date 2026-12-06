# Rétrospective : l'IA dans le produit et dans la façon de coder

- Auteur : Ryan Annic, tech-lead
- Écrite le 6 décembre 2026, après la démo du 3 décembre
- Sans coupable : on décrit des situations et des décisions, pas des personnes.
- Rédigée par un humain, mise en forme par une IA : le contenu et les avis sont ceux de l'auteur, dictés puis relus ; l'IA les a mis en forme et a rassemblé les faits cités (PR, ADR, lignes de code), vérifiés dans le dépôt.

## Ce que j'ai appris

Maîtriser l'IA est un point intéressant, qui ouvre une nouvelle porte dans les projets. Elle permet d'interagir plus facilement, et de créer des solutions à des problèmes qu'on ne pouvait pas résoudre avant elle.

Ce que le projet m'a appris concrètement, mesures à l'appui (ADR 0007, tests des 12 et 13 novembre sur mon poste, CPU) :

- **Un petit modèle local marche, mais lentement et pas toujours juste.** `qwen2.5:3b` écrit un français correct et un JSON toujours valide, en 18 à 38 s par fiche une fois chargé, environ 50 s à froid. Environ une réponse sur six était rejetée par le filtre, puis réussie au nouvel essai.
- **Un modèle plus petit invente davantage.** `llama3.2:1b` a été écarté : il inventait plus et écrivait au nom de Givaudan (« nous »).
- **Le modèle invente des détails plausibles.** Défauts relevés avec `qwen2.5:3b` : « bière artisanale » pour un fabricant de sodas, « parfums » pour une boulangerie, des phrases plates, parfois une question tournée vers Givaudan plutôt que vers le client.
- **En ligne, l'IA en direct ne peut pas être le socle de la démo.** Le quota gratuit d'OpenRouter est d'environ 50 requêtes par jour, et le service Render a mis plus de 2 minutes à se réveiller le 1er décembre (ADR 0009). D'où le choix du cache par défaut : les 15 fiches sont générées une fois, puis servies depuis `db/demo/fiches.json` ; la régénération en direct reste une option.

## Ce que j'ai construit pour la Data/IA

| Élément                 | Rôle                                                                                                                                                                                                                                                                                                                     | Source                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Service FastAPI `ia/`   | Rédige les fiches prospect (routes `/fiche`, `/answer`, `/health`)                                                                                                                                                                                                                                                       | `ia/main.py`, #49, #52                                         |
| Son contrat et ses clés | Contrat publié sur `/docs` ; clé `X-API-Key` entre le site et le service ; secrets hors du dépôt                                                                                                                                                                                                                         | `ia/main.py`, ADR 0009                                         |
| Garde-fous              | Le modèle ne reçoit que des faits numérotés et sourcés, et cite le numéro du fait qu'il reformule : la source affichée vient du fait, jamais du LLM. Un filtre rejette les réponses à la première personne ou sans fait cité ; nouvel essai, sinon erreur 502. Les fiches sont marquées « à vérifier » dans l'interface. | `ia/main.py:197`, `ia/main.py:287`, `ia/main.py:404`, ADR 0007 |
| Scripts                 | `db/demo/generer.py` fait rédiger les fiches et les garde en cache (`db/demo/fiches.json`) ; `db/equipe-data/enrichir.mjs` branche les tables de l'équipe Data sur le site                                                                                                                                               | #49, #95                                                       |
| Modèles                 | `qwen2.5:3b` en local par Ollama, puis un modèle gratuit d'OpenRouter en ligne, sans changer le code                                                                                                                                                                                                                     | ADR 0007, #55                                                  |

## Compétences travaillées

- **Comparer des modèles sur des mesures** : temps par fiche, taux de réponses rejetées, relecture des inventions (ADR 0007).
- **Écrire un prompt avec son filtre** : sortie JSON imposée, troisième personne, faits cités, nouvel essai.
- **Rendre le fournisseur interchangeable** : un seul format, `/chat/completions`, et le fournisseur choisi par variables d'environnement (`AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY`), sans toucher au code.

## L'IA pour coder

L'IA a été importante pour respecter les contraintes de temps, et `AGENTS.md` (#13) a été d'une grande aide. Ses règles précises ont cadré l'IA :

- le contrat `openapi.yaml` est mis à jour dans le même commit que la route (`AGENTS.md`, ligne 17) ;
- ne pas contredire un ADR accepté : en proposer un nouveau, puis s'arrêter (lignes 29 et 30) ;
- jamais `--no-verify`, jamais de commit hors du conteneur (lignes 35 et 36).

Chaque pull request porte aussi la case « Le code produit avec une IA est relu et compris » (`.github/pull_request_template.md`).

Certains aspects ont malgré tout dû être recadrés plusieurs fois :

- le responsive ;
- la prise de décision : par exemple, l'envie de déployer absolument sur un autre outil que Neon, ou l'ajout d'une animation qui n'était pas voulue.

Une fois recadrée, elle nous a permis de terminer le projet dans les temps, avec une qualité de code correcte.

Côté développement, l'IA a été d'une grande aide pour réaliser les tâches rapidement. Mais, comme le dit [la rétrospective collaboration](collaboration.md), accorder une trop grande confiance à l'IA, au détriment de ses propres connaissances ou sans vérification, peut être néfaste pour le projet.

## Avis : l'IA dans de futurs projets

Dans le produit, l'IA est appréciée : c'est un vrai gain de crédibilité pour l'outil.

Néanmoins, son usage abusif sur certains sites me fait dire qu'elle n'y sert que d'outil marketing, sans grand intérêt : j'ai par exemple vu des chatbots « boostés par l'IA » sur des sites d'une seule page.

Dans ce projet, le cache va dans l'autre sens : chaque fiche est générée une fois, puis servie sans nouvel appel au modèle.

## Risques

- **Faire confiance sans vérifier** : s'appuyer sur l'IA au détriment de ses propres connaissances, ou sans relecture, peut nuire au projet.
- **Envoyer des données à un modèle non validé** : aujourd'hui, les faits des prospects, y compris l'historique Givaudan (`ia/main.py:314`), partent vers un modèle gratuit d'OpenRouter que personne n'a validé. L'ADR 0007 l'anticipait : la confidentialité n'était pas un enjeu avec des données fictives, elle le deviendra avec de vraies données CRM.
- **L'IA pour vendre plutôt que pour innover** : le risque est de mettre de l'IA dans un but commercial, alors que les enjeux climatiques ne nous le permettent pas. Pour certains, l'IA est devenue un outil qui sert à vendre au lieu d'améliorer et d'innover.
