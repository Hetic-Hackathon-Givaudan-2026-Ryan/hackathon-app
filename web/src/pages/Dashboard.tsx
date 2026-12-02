import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { getBriefing, TODAY } from '../data/api';
import { useData } from '../lib/useData';
import { dejaVu, marquerVu, MASCOTTE, TUTO } from '../lib/tutoriel';
import ProspectTable, { columns } from '../components/ProspectTable';
import Tutoriel, { type Etape } from '../components/Tutoriel';
import { LoadError, Loading, ScoreLegend } from '../components/ui';

const today = new Date(TODAY).toLocaleDateString('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

// La visite guidée s'ouvre à la première visite, puis sur /?tutoriel
// (lien « Refaire la visite » du pied de page). Sa dernière étape ouvre la
// fiche du prospect n°1, où la visite continue (ProspectDetail).

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);

// Sur téléphone, la recherche est dans le menu replié : l'étape est retirée
const etapes = (top: string): Etape[] =>
  toutes(top).filter(
    (e) =>
      e.cible !== '[data-tuto="recherche"]' ||
      !window.matchMedia('(max-width: 860px)').matches,
  );

// Néroli parle à la première personne, sur un ton chaleureux ; les textes ne
// parlent que de ce que voit le commercial.
const toutes = (top: string): Etape[] => [
  {
    titre: 'Bienvenue !',
    texte: `Oh, c’est votre première visite ? Quel plaisir de vous rencontrer ! Moi, c’est ${MASCOTTE}, une petite goutte d’essence. Je vous fais faire le tour ?`,
    suivant: 'Avec plaisir',
  },
  {
    cible: 'tr.is-top',
    titre: 'Votre prospect n°1',
    texte: `Regardez qui arrive en tête : ${top} ! Ce fond vert, c’est le prospect le plus chaud du moment. On commence toujours par lui.`,
  },
  {
    cible: 'tr.is-top .col-score',
    titre: 'Son score',
    texte:
      'Cette note sur 100 résume tout : la taille de l’entreprise, ce qui bouge chez elle et la facilité à joindre la bonne personne. La petite flèche montre s’il monte ou s’il descend.',
  },
  {
    cible: 'tr.is-top .col-why',
    titre: 'Pourquoi maintenant',
    texte:
      'Voilà ce qui se passe chez lui en ce moment : un lancement, une levée de fonds, une usine qui ouvre… Le moment idéal pour l’appeler !',
  },
  {
    cible: '[data-tuto="recherche"]',
    titre: 'Retrouver un prospect',
    texte: `Vous cherchez quelqu’un en particulier ? Tapez son nom ici, ou ${isMac ? '⌘K' : 'Ctrl K'} depuis n’importe quelle page : je vous le retrouve en un clin d’œil.`,
  },
  {
    cible: 'tr.is-top .col-name a',
    titre: 'Ouvrons sa fiche',
    texte: `Envie d’en savoir plus sur ${top} ? Je vous montre sa fiche : c’est là que tout se prépare.`,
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
          highlightFirst
          cols={[
            columns.nameOnly,
            columns.zone,
            columns.size,
            columns.reach,
            columns.why,
            columns.score,
          ]}
        />
      </section>
      <ScoreLegend />
      {tuto && top && (
        <Tutoriel
          etapes={etapes(top.name)}
          onFin={finTuto}
          finLabel="Allons-y !"
          onTermine={() => {
            marquerVu(TUTO.accueil);
            navigate(`/prospects/${top.id}?tutoriel`);
          }}
        />
      )}
    </main>
  );
}
