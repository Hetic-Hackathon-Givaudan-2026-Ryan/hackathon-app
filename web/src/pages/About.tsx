import { Link } from 'react-router';
import { useJeu } from '../lib/jeu';

// Page « À propos » : ce que montre la démo, ce qui est réel, ce qui est
// simulé. Le bandeau « Version de démonstration » y renvoie.
export default function About() {
  const jeu = useJeu();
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
