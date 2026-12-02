import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { useJeu, type Jeu } from '../lib/jeu';
import { SEUILS } from '../lib/score';

// Page « À propos » : ce que montre la démo, ce qui est réel, ce qui est
// simulé. Le bandeau « Version de démonstration » y renvoie.
export default function About() {
  const jeu = useJeu();
  const { hash } = useLocation();
  // « Comment est calculé le score ? » mène à /a-propos#score : la section
  // n'existe qu'une fois le jeu connu, on y descend alors
  useEffect(() => {
    if (jeu && hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [jeu, hash]);
  return (
    <main className="page about">
      <p className="eyebrow">À propos</p>
      <h1>Une version de démonstration</h1>
      <p className="lede">
        Copilote commercial aide les commerciaux grands comptes de Givaudan à
        voir qui contacter, pourquoi maintenant, et à préparer l’appel. Ce
        prototype a été réalisé pendant le hackathon HETIC × Givaudan 2026 par
        l’équipe G01 Arom’hetic.
      </p>

      {jeu && (jeu === 'reel' ? <AboutReel /> : <AboutFictif />)}
      {jeu && <MethodeScore jeu={jeu} />}

      <section className="about__block">
        <h2>Comment c’est fait</h2>
        <p>
          Front en React et TypeScript, API Express, base PostgreSQL (Neon, ou
          le serveur de l’équipe pour la version en ligne). Les analyses sont
          rédigées par le service IA de l’équipe Data/IA (FastAPI, avec un
          modèle gratuit d’OpenRouter ou un modèle local via Ollama).
        </p>
      </section>

      <p>
        <Link className="link link--accent" to="/">
          ← Retour à l’accueil
        </Link>
      </p>
    </main>
  );
}

// Jeu de l'équipe data : vraies entreprises, sources publiques
function AboutReel() {
  return (
    <>
      <section className="about__block">
        <h2>Ce qui est réel</h2>
        <ul>
          <li>
            Les entreprises et leurs signaux : quinze entreprises françaises de
            l’agroalimentaire, choisies par l’équipe Data. Chaque fait vient
            d’une source publique (presse, site de l’entreprise, INSEE, BODACC),
            avec sa date.
          </li>
          <li>
            Le score sur 100, calculé par règles à partir de ces faits, sur cinq
            critères : Potentiel /30, Timing /25, Dynamique /20, Faisabilité /15
            et Budget /10. Une information manquante reçoit une valeur neutre,
            pas une pénalité. Le détail de chaque note est dans « Détail du
            score ».
          </li>
          <li>
            Le parcours complet : portefeuille, base des prospects, fiche
            prospect et préparation du rendez-vous.
          </li>
        </ul>
      </section>

      <section className="about__block">
        <h2>Ce qui reste à vérifier ou simulé</h2>
        <ul>
          <li>
            Les poids du score (30, 25, 20, 15, 10) sont un choix de l’équipe et
            de l’enseignant : aucun modèle ne les a appris, faute de données sur
            les ventes réelles de Givaudan.
          </li>
          <li>
            Les interlocuteurs sont des rôles à cibler : leur nom reste à
            identifier, et les coordonnées affichées sont les contacts généraux
            publics des entreprises. N’écrivez pas à ces adresses pour tester la
            démo.
          </li>
          <li>
            Aucun échange avec Givaudan n’est connu : l’historique n’est relié à
            aucun CRM, et les notes CRM restent dans votre navigateur. Les zones
            d’ombre de la préparation sont des repères génériques.
          </li>
          <li>
            Les fiches « À retenir » et « Questions à poser » sont rédigées à
            partir des faits, sans relecture : elles sont marquées « à vérifier
            ».
          </li>
          <li>
            L’utilisatrice est fixe, sans connexion. « Planifier un échange »
            affiche seulement un message, le formulaire « Signaler » n’est pas
            encore transmis, et la page Rendez-vous est vide.
          </li>
          <li>
            La démo se croit le 1er décembre 2026, date du calcul des scores.
          </li>
        </ul>
      </section>
    </>
  );
}

// Jeu fictif du dépôt (db/demo/prospects.json)
function AboutFictif() {
  return (
    <>
      <section className="about__block">
        <h2>Ce qui est réel</h2>
        <ul>
          <li>
            Le parcours complet : portefeuille, base des prospects, fiche
            prospect et préparation de l’appel.
          </li>
          <li>
            Le score sur 100, calculé par règles : Potentiel /60, Opportunité
            /30 (signaux et leur fraîcheur), Accessibilité /10.
          </li>
          <li>
            Les blocs « À retenir » et « Questions à poser » : rédigés par un
            modèle de langage à partir des faits du prospect. Le modèle et la
            date sont indiqués sur chaque fiche.
          </li>
        </ul>
      </section>

      <section className="about__block">
        <h2>Ce qui est simulé</h2>
        <ul>
          <li>
            Les entreprises, les personnes, les signaux et leurs sources sont
            inventés. Les adresses e-mail et les sites finissent en « .example
            », et les numéros de téléphone sont dans une plage réservée à la
            fiction (+33 1 99 00).
          </li>
          <li>
            Les fiches ont été rédigées à l’avance et gardées en base (un
            cache), sans relecture : elles sont marquées « à vérifier ». «
            Actualiser l’analyse » les réécrit en direct avec un modèle gratuit
            d’OpenRouter : la première demande peut prendre une à deux minutes
            (réveil du service), et le quota gratuit est limité. En cas d’échec,
            la fiche du cache reste affichée.
          </li>
          <li>
            L’utilisatrice est fixe, sans connexion. « Planifier un échange »
            affiche seulement un message, et le formulaire « Signaler » n’est
            pas encore transmis. La page Rendez-vous est vide.
          </li>
          <li>
            La démo se croit le 1er décembre 2026, pour que les « il y a N jours
            » restent stables.
          </li>
        </ul>
      </section>
    </>
  );
}

// Comment est calculé le score (lien « Comment est calculé le score ? » sous
// l'anneau). Jeu de l'équipe Data : sa grille à 5 critères ; jeu fictif : 3 axes.
const CRITERES = [
  {
    nom: 'Potentiel',
    points: 30,
    question: 'la taille de l’affaire',
    detail:
      'taille selon le CA (3 à 12), volume du projet : nouvelles gammes, nouveau pays (3 à 10), adéquation du secteur au portefeuille Givaudan (2 à 8).',
  },
  {
    nom: 'Timing',
    points: 25,
    question: 'le bon moment',
    detail:
      'stade du projet : plus il est précoce, plus le fournisseur reste à choisir (0 à 12) ; fraîcheur de la dernière actualité (0 à 8) ; fournisseur d’arômes en place ou non (0 à 5).',
  },
  {
    nom: 'Dynamique',
    points: 20,
    question: 'l’entreprise bouge-t-elle ?',
    detail:
      'croissance ou levée de fonds (0 à 8), urgence du lancement (1 à 6), conquête d’un pays, d’un canal ou d’un segment (2 à 6).',
  },
  {
    nom: 'Faisabilité',
    points: 15,
    question: 'Givaudan peut-il vraiment les aider ?',
    detail:
      'besoin aromatique visible (2 à 7), réglementation qui crée un besoin ou un frein (1 à 4), R&D capable de tester des échantillons (1 à 4).',
  },
  {
    nom: 'Budget',
    points: 10,
    question: 'peuvent-ils payer ?',
    detail: 'positionnement prix (1 à 5) et santé financière (0 à 5).',
  },
];

function MethodeScore({ jeu }: { jeu: Jeu }) {
  return (
    <section className="about__block" id="score">
      <h2>Comment est calculé le score</h2>
      {jeu === 'reel' ? (
        <>
          <p>
            Le score répond à une question : est-ce le bon moment pour qu’un
            commercial Givaudan appelle cette entreprise ? L’équipe Data
            collecte des faits (CA, actualités, dates…), et une règle fixe
            transforme chaque fait en points. Le total est sur 100, réparti sur
            cinq critères.
          </p>
          <ul>
            {CRITERES.map((c) => (
              <li key={c.nom}>
                <b>
                  {c.nom} ({c.points} points)
                </b>{' '}
                : {c.question}
                {c.question.endsWith('?') ? '' : '.'}{' '}
                {c.detail.charAt(0).toUpperCase()}
                {c.detail.slice(1)}
              </li>
            ))}
          </ul>
          <p>
            Trois principes : chaque point vient d’un fait daté et sourcé ; une
            information manquante reçoit une valeur neutre plutôt qu’une
            pénalité ; et les poids sont un choix de l’équipe et de
            l’enseignant, pas un modèle appris, faute de ventes réelles pour
            l’entraîner.
          </p>
        </>
      ) : (
        <p>
          Le score sur 100 est calculé par règles sur trois axes : Potentiel /60
          (taille et adéquation), Opportunité /30 (signaux et leur fraîcheur),
          Accessibilité /10 (le bon interlocuteur).
        </p>
      )}
      <p>
        Paliers : {SEUILS.chaud} et plus, à prioriser ; de {SEUILS.tiede} à{' '}
        {SEUILS.chaud - 1}, à suivre ; en dessous, en veille. Sur l’anneau,
        chaque couleur est un critère : passez la souris dessus pour en voir le
        détail.
      </p>
    </section>
  );
}
