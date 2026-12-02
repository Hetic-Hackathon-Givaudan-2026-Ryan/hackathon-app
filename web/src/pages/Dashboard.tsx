import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { Prospect } from '../types';
import { getBriefing, TODAY } from '../data/api';
import { longDate } from '../lib/format';
import { SEUILS } from '../lib/score';
import { statut, STATUT_LABEL } from '../lib/statut';
import { tailleLabel } from '../lib/taille';
import { useData } from '../lib/useData';
import { dejaVu, marquerVu, MASCOTTE, TUTO } from '../lib/tutoriel';
import ScorePopover from '../components/ScorePopover';
import Tutoriel, { type Etape } from '../components/Tutoriel';
import {
  CompanyMark,
  LoadError,
  Loading,
  ProjetTags,
  ScoreRing,
  Source,
} from '../components/ui';

const today = new Date(TODAY).toLocaleDateString('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

// Seuil du compteur « À prioriser » de la maquette v3
const A_PRIORISER = SEUILS.chaud;

// « quatre » plutôt que « 4 » dans la phrase d'accueil, comme sur la maquette
const MOTS = ['aucun', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept'];
const enLettres = (n: number) => MOTS[n] ?? String(n);

const majuscule = (s: string) =>
  s.charAt(0).toUpperCase() + s.slice(1).replace(/\.?$/, '.');

const rang = (n: number) => (n === 1 ? '1er' : `${n}e`);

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
    cible: '.priorite__titre',
    titre: 'Votre priorité n°1',
    texte: `Regardez qui arrive en tête : ${top} ! C’est le prospect le plus prometteur du moment. On commence toujours par lui.`,
  },
  {
    cible: '.priorite .ring',
    titre: 'Son score',
    texte:
      'Cette note sur 100 résume tout : la taille de l’affaire, le bon moment, ce qui bouge chez lui… Chaque couleur de l’anneau en est une part.',
  },
  {
    cible: '.priorite__why',
    titre: 'Pourquoi maintenant',
    texte:
      'Voilà ce qui se passe chez lui en ce moment, avec la source : un lancement, une levée de fonds, une usine qui ouvre… Le moment idéal pour l’appeler !',
  },
  {
    cible: '.ensuite',
    titre: 'Et ensuite',
    texte:
      'Les suivants de la semaine sont juste là. Le badge vous dit si Givaudan les connaît déjà.',
  },
  {
    cible: '[data-tuto="recherche"]',
    titre: 'Retrouver un prospect',
    texte: `Vous cherchez quelqu’un en particulier ? Tapez son nom ici, ou ${isMac ? '⌘K' : 'Ctrl K'} depuis n’importe quelle page : je vous le retrouve en un clin d’œil.`,
  },
  {
    cible: '.priorite__cta',
    titre: 'Préparons le rendez-vous',
    texte: `Envie d’en savoir plus sur ${top} ? Je vous montre sa fiche : c’est là que tout se prépare.`,
  },
];

function Statut({ p }: { p: Prospect }) {
  const s = statut(p);
  return <span className={`statut statut--${s}`}>{STATUT_LABEL[s]}</span>;
}

// Carte « Ensuite, cette semaine » : toute la carte ouvre la fiche
function Suivant({ p }: { p: Prospect }) {
  return (
    <li>
      <Link className="suivant" to={`/prospects/${p.id}`}>
        <span className="suivant__head">
          <CompanyMark name={p.name} />
          <span className="suivant__nom">
            <b>{p.name}</b>
            <small>
              {p.city}, {p.country}
            </small>
          </span>
          <span className="suivant__go" aria-hidden="true">
            ›
          </span>
        </span>
        <Statut p={p} />
        <span className="suivant__why">{majuscule(p.why)}</span>
        <span className="suivant__score">
          <span className="jauge" aria-hidden="true">
            <i style={{ width: `${p.score.total}%` }}></i>
          </span>
          <b aria-label={`Score ${p.score.total} sur 100`}>{p.score.total}</b>
        </span>
      </Link>
    </li>
  );
}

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

  const { user, priorities, followed, toPrioritise } = data;
  const [top, ...ensuite] = priorities;
  const signal = top?.signals[0];

  return (
    <main className="page accueil">
      <header className="accueil__head">
        <div>
          <p className="accueil__date">{majuscule(today).slice(0, -1)}</p>
          <h1>Bonjour, {user.firstName}.</h1>
          <p className="lede">
            {top
              ? `Une priorité, ${enLettres(ensuite.length)} prospects à suivre cette semaine.`
              : 'Aucun prospect à suivre pour le moment.'}
          </p>
        </div>
        <dl className="compteurs">
          <div>
            <dt>Prospects suivis</dt>
            <dd>{followed}</dd>
          </div>
          <div>
            <dt>À prioriser ({A_PRIORISER}+)</dt>
            <dd>{toPrioritise}</dd>
          </div>
        </dl>
      </header>

      {top && (
        <section className="priorite" aria-labelledby="priorite-nom">
          <div className="priorite__corps">
            <p className="priorite__etiquette">
              <span className="pulse" aria-hidden="true"></span>
              Priorité n°1 · le bon moment pour agir
            </p>
            <div className="priorite__titre">
              <CompanyMark name={top.name} size="lg" />
              <div>
                <h2 id="priorite-nom">{top.name}</h2>
                <p className="priorite__meta">
                  {top.brands && `${top.brands} · `}
                  {top.country}, {top.city} · {top.size} · {top.segment}
                  <Statut p={top} />
                  <ProjetTags
                    projectType={top.projectType}
                    budgetAlert={top.budgetAlert}
                  />
                </p>
              </div>
            </div>
            <div className="priorite__why">
              <p>{majuscule(top.why)}</p>
              {signal && (
                <p className="priorite__source">
                  Source : <Source label={signal.source} url={signal.url} /> ·{' '}
                  {longDate(signal.date)}
                </p>
              )}
            </div>
            <Link
              className="btn btn--primary priorite__cta"
              to={`/prospects/${top.id}#preparation`}
            >
              Préparer le rendez-vous →
            </Link>
          </div>
          <div className="priorite__score">
            <ScoreRing
              score={top.score}
              caption={`sur 100 · ${rang(top.score.rank)} sur ${followed}`}
            />
            <ul className="priorite__axes">
              {top.score.axes.map((a, i) => (
                <li key={a.label}>
                  <span className={`dot axis-${i}`} aria-hidden="true"></span>
                  {a.label} {a.value}/{a.max}
                </li>
              ))}
            </ul>
            {/* Le détail du calcul, dès l'accueil (même panneau que la fiche) */}
            <ScorePopover
              score={top.score}
              total={followed}
              company={{
                size: tailleLabel(top.size),
                revenue: top.revenue,
                growth: top.signals.find(
                  (x) => x.kind === 'Expansion' || x.kind === 'Levée de fonds',
                )?.summary,
              }}
            />
          </div>
        </section>
      )}

      {ensuite.length > 0 && (
        <section className="ensuite" aria-labelledby="ensuite">
          <div className="ensuite__head">
            <h2 id="ensuite">Ensuite, cette semaine</h2>
            <Link className="link" to="/prospects">
              Tous les prospects →
            </Link>
          </div>
          <ul className="ensuite__cartes">
            {ensuite.map((p) => (
              <Suivant key={p.id} p={p} />
            ))}
          </ul>
        </section>
      )}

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
