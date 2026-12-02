import { Link } from 'react-router';

// Page « À propos » : ce que montre la démo, ce qui est réel, ce qui est
// simulé. Le bandeau « Version de démonstration » y renvoie.
export default function About() {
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
            La démo se croit le 12 novembre 2026, pour que « il y a 8 jours »
            reste vrai.
          </li>
        </ul>
      </section>

      <section className="about__block">
        <h2>Comment c’est fait</h2>
        <p>
          Front en React et TypeScript, API Express, base PostgreSQL chez Neon,
          le tout hébergé sur Render. Les fiches ont été rédigées hors ligne par
          le service IA de l’équipe Data/IA (FastAPI, avec un modèle gratuit
          d’OpenRouter ou un modèle local via Ollama).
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
