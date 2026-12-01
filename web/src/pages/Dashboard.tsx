import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { getBriefing, TODAY } from '../data/api';
import { useData } from '../lib/useData';
import { dejaVu, marquerVu, TUTO } from '../lib/tutoriel';
import ProspectTable, { columns } from '../components/ProspectTable';
import Tutoriel, { type Etape } from '../components/Tutoriel';
import { LoadError, Loading } from '../components/ui';

const today = new Date(TODAY).toLocaleDateString('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

// La visite guidée s'ouvre à la première visite, puis sur /?tutoriel
// (lien « Revoir le tutoriel » du pied de page). Sa dernière étape ouvre la
// fiche du prospect n°1, où la visite continue (ProspectDetail).

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);

// Sur téléphone, la recherche est dans le menu replié : l'étape est retirée
const etapes = (top: string): Etape[] =>
  toutes(top).filter(
    (e) =>
      e.cible !== '[data-tuto="recherche"]' ||
      !window.matchMedia('(max-width: 860px)').matches,
  );

const toutes = (top: string): Etape[] => [
  {
    cible: 'tr.is-top',
    titre: 'Votre prospect n°1',
    texte: `${top} est le plus chaud du moment : il arrive en tête, sur fond vert. C’est par lui qu’on commence.`,
  },
  {
    cible: 'tr.is-top .col-score',
    titre: 'Son score',
    texte:
      'Une note sur 100 : la taille de l’entreprise, ses signaux récents et l’accès à un bon interlocuteur. La flèche montre son évolution.',
  },
  {
    cible: 'tr.is-top .col-why',
    titre: 'Pourquoi maintenant',
    texte:
      'Le signal qui en fait une priorité cette semaine : un lancement, une levée de fonds, une usine qui ouvre…',
  },
  {
    cible: '[data-tuto="recherche"]',
    titre: 'Retrouver un prospect',
    texte: `Cherchez une entreprise ici, ou tapez ${isMac ? '⌘K' : 'Ctrl K'} depuis n’importe quelle page.`,
  },
  {
    cible: 'tr.is-top .col-name a',
    titre: 'Ouvrons sa fiche',
    texte:
      'Tout pour préparer l’appel : ce qu’il faut retenir, les questions à poser et les bons contacts. On la parcourt ensemble ?',
  },
];

export default function Dashboard() {
  const { data, error } = useData('briefing', getBriefing);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [vu, setVu] = useState(() => dejaVu(TUTO.accueil));
  const tuto = params.has('tutoriel') || !vu;

  const finTuto = () => {
    marquerVu(TUTO.accueil);
    setVu(true);
    if (params.has('tutoriel')) setParams({}, { replace: true });
  };

  if (error)
    return (
      <main className="page">
        <LoadError error={error} />
      </main>
    );
  if (!data)
    return (
      <main className="page">
        <Loading />
      </main>
    );

  const { user, priorities } = data;
  const top = priorities[0];

  return (
    <main className="page">
      <p className="eyebrow">{today}</p>
      <h1>Bonjour, {user.firstName}</h1>
      <p className="lede">
        {priorities.length} prospects à prioriser cette semaine.
        {top && ` ${top.name} arrive en tête.`}
      </p>

      <section className="board" aria-labelledby="prioritaires">
        <div className="board__head">
          <h2 id="prioritaires">
            <span className="board__icon" aria-hidden="true">
              ☰
            </span>
            Vos prospects prioritaires
            <span className="count-pill">{priorities.length}</span>
          </h2>
          <Link className="link link--accent" to="/prospects">
            Voir tous les prospects →
          </Link>
        </div>
        <ProspectTable
          caption="Prospects prioritaires, triés par score"
          rows={priorities}
          headless
          highlightFirst
          cols={[
            columns.nameOnly,
            columns.zone,
            columns.size,
            columns.why,
            columns.score,
          ]}
        />
      </section>
      {tuto && top && (
        <Tutoriel
          etapes={etapes(top.name)}
          onFin={finTuto}
          finLabel="Voir sa fiche"
          onTermine={() => {
            marquerVu(TUTO.accueil);
            navigate(`/prospects/${top.id}?tutoriel`);
          }}
        />
      )}
    </main>
  );
}
