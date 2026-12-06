# Rétrospective : collaboration avec la Data/IA et le Product

- Auteur : Ryan Annic, tech-lead
- Écrite le 6 décembre 2026, après la démo du 3 décembre
- Sans coupable : on décrit des situations et des décisions, pas des personnes.
- Rédigée par un humain, mise en forme par une IA : le contenu et les avis sont ceux de l'auteur, dictés puis relus ; l'IA les a mis en forme et a rassemblé les faits cités (PR, tickets, ADR), vérifiés dans le dépôt.

## Contexte

Copilote commercial pour Givaudan : un tableau de bord qui dit à un commercial quel prospect appeler, pourquoi maintenant, et comment préparer le rendez-vous. Trois équipes : la Data/IA (données des prospects, score, choix du modèle), le Product (besoins, maquettes Figma, priorités, démo) et le tech-lead (application, CI, déploiement).

Semaine 2 : épauler la Data/IA, mettre le produit en ligne, le finir pour la démo du 3 décembre.

## Chronologie

| Date          | Fait                                                                                                                                                 | Source                                        |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| 5 nov.        | CI « qualité » (lint, format, build), hook de pré-commit, modèle de PR                                                                               | #2, #3                                        |
| 9 nov.        | Ticket « choisir entre le service IA FastAPI et l'appel direct depuis l'API »                                                                        | #11                                           |
| 12 nov.       | Le Product ouvre l'EPIC 03 et ses user stories sur GitHub                                                                                            | #30 à #42                                     |
| 13 nov.       | Tranche verticale M2 (`docker compose up`), tag `m2` ; PR « livrables Data/IA » ouverte par l'équipe Data/IA                                         | #49, #50                                      |
| 14 au 29 nov. | Aucune pull request fusionnée                                                                                                                        | `gh pr list --state merged`                   |
| 30 nov.       | Mise en ligne sur Render et Neon, puis régénération des fiches par OpenRouter ; PR « RAG et routeur de scoring » ouverte par l'équipe Data/IA        | #52, #55, #60                                 |
| 1er déc.      | CI « python » (ruff et import du service IA) ; bascule sur le VPS de l'équipe                                                                        | #62, #71, ADR 0009                            |
| 2 déc.        | Retours du Product ouverts en tickets ; refonte d'après la maquette Figma v3 ; jeu de données de l'équipe Data branché ; quatre releases dans `main` | #87 à #91, #92, #93, #95, #94, #96, #98, #100 |
| 3 déc.        | Démo finale                                                                                                                                          |                                               |
| 6 déc.        | Déploiement automatique du VPS depuis `main`                                                                                                         | #103                                          |

Sur les 36 pull requests fusionnées, 23 l'ont été du 30 novembre au 3 décembre, dont 9 le seul 2 décembre.

## Avec la Data/IA

Le principal problème a été la méconnaissance de certains sujets techniques, et le manque d'information sur l'IA et sur le choix entre les différents modèles. La réflexion sur l'IA est restée trop courte, ce qui a mené à une confiance trop grande dans ses réponses, sans relecture comprise.

En face, une bonne volonté notable et une vraie envie d'apprendre. La communication a été excellente, et sous la pression l'équipe est restée soudée.

Je pense qu'avec une organisation plus cadrée sur leurs limites, sur l'apprentissage en autonomie et sur la veille de leurs outils, ils peuvent progresser rapidement.

**L'intégration est passée entièrement par moi.** Les 36 pull requests fusionnées sont les miennes. Les deux pull requests de l'équipe Data/IA, #50 (13 novembre) et #60 (30 novembre), n'ont jamais été fusionnées : leurs données sont arrivées par leur base Neon, et je les ai branchées sur le site (#93, #95). Cela a fait du tech-lead un goulot d'étranglement, et la Data/IA n'a pas vécu le parcours complet d'une contribution jusqu'à `main`.

**Une décision prise avec eux : les paliers du score.** Leurs scores réels plafonnent vers 70 sur 100. Plutôt que de leur demander de refaire leur barème la veille de la démo, j'ai recalé les paliers du site à 65 (« à prioriser ») et 55 (« à suivre ») (`web/src/lib/score.ts`, #92, #93).

## Avec le Product

Le rythme de livrables réguliers les a forcés à être très productifs, et la communication a été excellente malgré la pression. Le Product a su prioriser les étapes à suivre, avec un appui technique de ma part.

Nous n'avons pas pu mettre en place le suivi des tickets sur GitHub comme prévu, à cause d'un problème avec l'outil. Le Product a pourtant pris en main GitHub assez vite, alors que c'était leur première fois : ils y ont ouvert l'EPIC 03 et ses user stories (#30 à #42), puis les retours du 2 décembre (#87 à #91). Pour le reste, nous avons compensé avec des tickets dans un tableur Excel, reliés aux retours clients et priorisés avec la méthode MoSCoW.

La maquette Figma a été tenue à jour. Certains ajustements ont dû être faits ensemble pour sortir le projet à temps.

**Le 2 décembre, veille de la démo, il n'y a pas eu de gel du code.** La refonte d'après la maquette Figma v3 (#92) et quatre releases (#94, #96, #98, #100) ont été fusionnées ce jour-là, alors que le cours demandait un gel au moins un jour avant la démo. La release #96 a cassé le site Render (erreur 500) : la base Neon de production n'avait pas encore les nouvelles colonnes, dont `signals.url` (#95). Je l'ai corrigé le jour même en ajoutant les colonnes ; depuis, la base est migrée avant la release.

Dans l'ensemble, une très bonne collaboration.

## Décisions du tech-lead

- **Une CI « python » en plus de la CI « qualité »** (#62) : protéger le projet d'erreurs comme des dépendances inutiles ou du code mort.
- **Quitter Render pour le VPS de l'équipe** (#71, ADR 0009) : avec 750 heures gratuites par mois pour tout le compte, Render ne permettait pas de tenir jusqu'au 31 décembre. Le service IA reste sur Render, seul à consommer ces heures.
- **Recaler les paliers du score** sur les données de l'équipe Data plutôt que de faire refaire leur barème (voir plus haut).
- **Décisions laissées ouvertes** : le ticket #11 (service IA FastAPI ou appel direct depuis l'API), ouvert le 9 novembre, n'a jamais été tranché ; les deux voies existent encore dans le code. Les tickets #9, #10 et #16 de novembre sont aussi restés ouverts au tag `m3`.

## La prochaine fois

- **Le déploiement** : j'ai choisi la solution que je connaissais, un VPS, au détriment du moindre coût. Le VPS ne respecte techniquement pas le budget de 0 €. Une architecture gratuite était possible, par exemple le front sur Netlify, l'API sur Koyeb ou Render, et la base sur Neon ; je ne l'ai pas comparée. Il fallait chercher et comparer davantage d'alternatives.
- **L'accompagnement de la Data/IA** : les accompagner plus en détail, leur fournir plus de notes et de conseils, et les guider dans des choix que je connais, par exemple les API. Et les accompagner jusqu'à la fusion de leurs propres pull requests, au lieu d'intégrer leur travail à leur place.
- **Le gel avant la démo** : le fixer avec le Product et le tenir.

## Actions (trois au plus)

1. **Au lancement, un tableau écrit de qui décide quoi** entre la Data/IA, le Product et le tech-lead, joint au README.
2. **Un ADR comparant au moins deux hébergeurs**, offres datées, avant toute mise en ligne.
3. **Un gel du code la veille de chaque démo**, inscrit au planning avec le Product.
