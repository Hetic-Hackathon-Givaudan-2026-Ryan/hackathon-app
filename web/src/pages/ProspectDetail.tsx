import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import type { Contact, FicheInfo, Prospect, Question } from '../types';
import {
  getIaStatus,
  getProspect,
  getProspects,
  regenerateFiche,
  SOURCE,
  type IaStatus,
} from '../data/api';
import { useData } from '../lib/useData';
import { dejaVu, marquerVu, MASCOTTE, TUTO } from '../lib/tutoriel';
import ScorePopover from '../components/ScorePopover';
import Mascotte from '../components/Mascotte';
import Tutoriel, { type Etape } from '../components/Tutoriel';
import {
  LoadError,
  Loading,
  RichText,
  CompanyMark,
  ScoreRing,
  useDismiss,
  useToast,
} from '../components/ui';

// Tendance sous l'anneau du score : flèche colorée, signe et texte
function Trend({ value }: { value: number }) {
  const kind = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
  return (
    <p className={`hero__trend trend trend--${kind}`}>
      <span aria-hidden="true">
        {kind === 'up' ? '▲' : kind === 'down' ? '▼' : '–'}
      </span>
      {value > 0 ? `+${value} pts` : value < 0 ? `${value} pts` : 'Stable'}
      <small> · depuis la semaine dernière</small>
    </p>
  );
}

// Qui a rédigé la fiche : pré-rédigée en base, ou régénérée à la demande
function ficheLabel(fiche: FicheInfo | undefined, sources: number) {
  if (!fiche) return `Généré par l’IA · ${sources} sources · à vérifier`;
  if (fiche.model.startsWith('maquette')) return 'Rédigé pour la maquette';
  const when = new Date(fiche.createdAt).toLocaleString('fr-FR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${fiche.origin === 'regeneration' ? 'Régénéré' : 'Pré-rédigé'} par l’IA (${fiche.model}) · ${when} · à vérifier`;
}

// Mode « api » : état du modèle d'IA, relu toutes les 3 s tant qu'il n'est
// pas prêt (au premier lancement, il se télécharge pendant quelques minutes)
function useIaStatus(enabled: boolean) {
  const [status, setStatus] = useState<IaStatus>();
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = () =>
      getIaStatus()
        .catch((): IaStatus => ({
          ready: false,
          state: 'injoignable',
          detail: 'Service IA injoignable',
        }))
        .then((s) => {
          if (!active) return;
          setStatus(s);
          // Version de démonstration : rien à attendre, on arrête de demander
          if (!s.ready && s.state !== 'desactive')
            timer = setTimeout(poll, 3000);
        });
    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [enabled]);
  return status;
}

const waitLabel = (ia: IaStatus) =>
  ia.state === 'desactive'
    ? 'Régénération désactivée (démo)'
    : ia.state === 'telechargement'
      ? `Modèle IA en téléchargement… ${ia.progress ?? 0} %`
      : ia.state === 'chargement'
        ? 'Modèle IA en cours de chargement…'
        : 'IA en cours de démarrage…';

const linkLabel = (links: Question['links']) =>
  links === 'contacts'
    ? 'lié aux interlocuteurs'
    : `lié ${links.length > 1 ? 'aux points' : 'au point'} ${links.join(' et ')}`;

// Icônes au trait des boutons de contact, 14 px, dans la couleur du texte
const contactIcon = {
  mail: 'M3 5h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm-1 1 8 6 8-6',
  phone:
    'M6.5 3H4a1 1 0 0 0-1 1c0 7.2 5.8 13 13 13a1 1 0 0 0 1-1v-2.5a1 1 0 0 0-.8-1l-3-.7a1 1 0 0 0-1 .4l-1 1.3a10 10 0 0 1-4.6-4.6l1.3-1a1 1 0 0 0 .4-1l-.7-3a1 1 0 0 0-1-.9z',
};
const ContactIcon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <path
      d={d}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

// Visite guidée de la fiche, dans l'ordre de lecture d'un commercial. Néroli
// parle à la première personne, sur un ton chaleureux, et se présente si l'on
// arrive ici sans être passé par l'accueil. Les blocs absents (pas de
// questions, pas d'interlocuteur, régénération sans l'API) sont retirés.
function etapesFiche(p: Prospect, total: number, presenter: boolean): Etape[] {
  const rang = p.score.rank === 1 ? '1er' : `${p.score.rank}e`;
  const etapes: (Etape | false)[] = [
    presenter && {
      titre: 'Bienvenue !',
      texte: `Oh, une nouvelle tête ! Quel plaisir de vous rencontrer. Moi, c’est ${MASCOTTE}, une petite goutte d’essence. Je vous fais découvrir la fiche de ${p.name} ?`,
      suivant: 'Avec plaisir',
    },
    {
      cible: '.hero__why',
      titre: 'Pourquoi maintenant',
      texte:
        'Tout commence ici : la bonne raison de l’appeler cette semaine. Glissez-la dès votre première phrase, ça fait toujours son effet !',
    },
    {
      cible: '.hero__score',
      titre: `Son score : ${p.score.total}/100`,
      texte: `${rang} sur ${total || 'tous les'} prospects. Trois ingrédients : le Potentiel (la taille et la solidité de l’entreprise), l’Opportunité (ce qui bouge chez elle) et l’Accessibilité (la bonne personne à joindre).`,
    },
    {
      cible: '.score-pop__trigger',
      titre: 'Les coulisses du score',
      texte:
        'Curieux de savoir comment je compte ? Tout le détail est ici, point par point. Une entreprise qui grandit y est même signalée.',
    },
    {
      cible: '.actions',
      titre: 'Passer à l’action',
      texte:
        'Quand le moment est venu, tout est là : contacter la bonne personne, préparer l’appel ou caler un rendez-vous.',
    },
    {
      cible: '#recap-bloc',
      titre: 'À retenir',
      texte:
        'L’essentiel avant votre rendez-vous, en quelques points. Chacun indique d’où vient l’information : pratique pour en parler avec assurance.',
    },
    SOURCE === 'api' && {
      cible: '[data-tuto="regenerer"]',
      titre: 'Une fiche toute fraîche',
      texte:
        'Du nouveau chez ce prospect ? Un clic ici et je vous prépare une fiche à jour.',
    },
    p.questions.length > 0 && {
      cible: '[data-tuto="questions"]',
      titre: 'Les bonnes questions',
      texte:
        'De quoi faire parler votre interlocuteur de ses projets. Passez la souris sur une question : je vous montre sur quels points elle s’appuie.',
    },
    p.contacts.length > 0 && {
      cible: '#interlocuteurs-bloc',
      titre: 'Qui appeler ?',
      texte:
        'Les personnes à connaître, et leur rôle dans la décision. Le badge « Recommandé » ? C’est par elle que je commencerais.',
    },
    p.contacts.length > 0 && {
      cible: '.contacts__actions',
      titre: 'Un clic, et c’est parti',
      texte:
        'Écrivez un e-mail ou appelez directement, sans chercher les coordonnées.',
    },
    {
      cible: '[data-tuto="historique"]',
      titre: 'Votre histoire commune',
      texte:
        'Ce que Givaudan a déjà vécu avec ce prospect. Idéal pour reprendre la conversation là où elle s’était arrêtée.',
    },
    {
      cible: '[data-tuto="preparer"]',
      titre: 'À vous de jouer !',
      texte:
        'Avant de décrocher, « Préparer l’appel » vous remet l’essentiel sous les yeux. Je vous souhaite un excellent rendez-vous !',
    },
  ];
  return etapes.filter((e): e is Etape => !!e);
}

// « Signaler » : dire ce qui ne va pas dans la fiche, en un choix et un mot
const RAISONS = [
  'Information fausse',
  'Information dépassée',
  'Source introuvable ou erronée',
  'Autre',
];

function Signaler() {
  const notify = useToast();
  const [ouvert, setOuvert] = useState(false);
  const [raison, setRaison] = useState('');
  const [detail, setDetail] = useState('');
  const [erreur, setErreur] = useState(false);

  const fermer = () => {
    setOuvert(false);
    setRaison('');
    setDetail('');
    setErreur(false);
  };

  if (!ouvert)
    return (
      <p className="panel__foot">
        Une info est fausse ?{' '}
        <button type="button" className="link" onClick={() => setOuvert(true)}>
          Signaler
        </button>
      </p>
    );

  return (
    <form
      className="signaler"
      onSubmit={(e) => {
        e.preventDefault();
        if (!raison) {
          setErreur(true);
          return;
        }
        notify(`Merci pour votre retour : « ${raison} »`);
        fermer();
      }}
    >
      <fieldset>
        <legend>Qu’est-ce qui ne va pas ?</legend>
        <div className="signaler__raisons">
          {RAISONS.map((r) => (
            <label key={r} className={raison === r ? 'is-on' : undefined}>
              <input
                type="radio"
                name="raison"
                value={r}
                checked={raison === r}
                onChange={() => {
                  setRaison(r);
                  setErreur(false);
                }}
              />
              {r}
            </label>
          ))}
        </div>
        {erreur && (
          <p className="signaler__erreur" role="alert">
            Choisissez une raison.
          </p>
        )}
      </fieldset>
      <label className="signaler__detail">
        Précisez (facultatif)
        <textarea
          rows={2}
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          placeholder="Ex. : le lancement a été repoussé à 2028"
        />
      </label>
      <div className="signaler__actions">
        <button type="button" className="btn" onClick={fermer}>
          Annuler
        </button>
        <button type="submit" className="btn btn--primary">
          Envoyer
        </button>
      </div>
    </form>
  );
}

// « Contacter … » : petit menu d'actions sur l'interlocuteur recommandé
function ContactMenu({ contact }: { contact: Contact }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const notify = useToast();
  useDismiss(open, () => setOpen(false), [panel, trigger], trigger);

  const copy = async () => {
    setOpen(false);
    try {
      await navigator.clipboard.writeText(contact.email);
      notify(`Adresse de ${contact.name} copiée`);
    } catch {
      notify(contact.email);
    }
  };

  return (
    <div className="fmenu">
      <button
        ref={trigger}
        type="button"
        className="btn btn--primary"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen(!open)}
      >
        Contacter {contact.name}
        <span className="pill__caret" aria-hidden="true">
          •
        </span>
      </button>
      <div
        ref={panel}
        className="fmenu__panel fmenu__panel--start"
        data-open={open}
        inert={!open}
      >
        <a className="fmenu__item" href={`mailto:${contact.email}`}>
          Écrire un e-mail
        </a>
        {contact.phone && (
          <a
            className="fmenu__item"
            href={`tel:${contact.phone.replace(/\s/g, '')}`}
          >
            Appeler le {contact.phone}
          </a>
        )}
        <button type="button" className="fmenu__item" onClick={copy}>
          Copier l’adresse e-mail
        </button>
      </div>
    </div>
  );
}

export default function ProspectDetail() {
  const { id = '' } = useParams();
  const {
    data: loaded,
    loading,
    error,
  } = useData(`prospect-${id}`, () => getProspect(id));
  // Fiche régénérée pendant la visite : remplace celle du chargement
  const [regenerated, setRegenerated] = useState<Prospect>();
  const [writing, setWriting] = useState(false);
  const ia = useIaStatus(SOURCE === 'api');
  const iaWaiting = !!ia && !ia.ready;
  const p = regenerated?.id === id ? regenerated : loaded;
  const { data: all } = useData('prospects', getProspects);
  const notify = useToast();
  const [linked, setLinked] = useState<Question['links'] | null>(null);
  const [flash, setFlash] = useState(false);
  const recapRef = useRef<HTMLElement>(null);
  const { hash } = useLocation();
  // Visite guidée : à la première fiche ouverte, puis sur ?tutoriel (suite
  // de la visite de l'accueil)
  const [params, setParams] = useSearchParams();
  const [tutoVu, setTutoVu] = useState(() => dejaVu(TUTO.fiche));
  // Arrivée directe sur une fiche, sans la visite de l'accueil : Néroli se présente
  const [presenter] = useState(() => !dejaVu(TUTO.accueil));
  const tuto = params.has('tutoriel') || !tutoVu;
  const finTuto = () => {
    marquerVu(TUTO.fiche);
    setTutoVu(true);
    if (params.has('tutoriel')) setParams({}, { replace: true });
  };

  // Arrivée depuis le copilote : faire défiler jusqu'au bloc demandé
  useEffect(() => {
    if (!p || !hash) return;
    const el = document.getElementById(
      hash === '#interlocuteurs' ? 'interlocuteurs-bloc' : 'recap-bloc',
    );
    el?.scrollIntoView({ block: 'start' });
  }, [p, hash]);

  if (loading)
    return (
      <main className="page">
        <Loading>
          {SOURCE === 'ia'
            ? 'L’IA rédige la fiche… (environ 15 s)'
            : 'Chargement…'}
        </Loading>
      </main>
    );
  if (error)
    return (
      <main className="page">
        <LoadError error={error} />
      </main>
    );
  if (!p)
    return (
      <main className="page">
        <p>
          Ce prospect n’existe pas ou plus.{' '}
          <Link className="link" to="/prospects">
            Retour à la liste
          </Link>
        </p>
      </main>
    );

  const contact = p.contacts.find((c) => c.recommended) ?? p.contacts[0];
  const [potential, opportunity, access] = p.score.axes;

  const prepare = () => {
    const el = recapRef.current;
    if (!el) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
    setFlash(true);
    setTimeout(() => setFlash(false), 1200);
  };

  // OpenRouter ou autre API distante : l'IA n'est plus « locale »
  const iaName = ia?.provider === 'openai' ? 'l’IA' : 'l’IA locale';

  const regenerate = async () => {
    setWriting(true);
    try {
      const res = await regenerateFiche(p.id);
      setRegenerated(res.prospect);
      notify(
        res.status === 'regeneree'
          ? `Nouvelle fiche rédigée par ${iaName}`
          : `L’IA n’a pas pu rédiger la fiche (${res.reason}) : fiche actuelle conservée`,
      );
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Régénération impossible');
    } finally {
      setWriting(false);
    }
  };

  const isLinked = (n: number) => Array.isArray(linked) && linked.includes(n);

  return (
    <main className="page">
      <nav className="crumbs" aria-label="Fil d’Ariane">
        <Link to="/prospects">Prospects</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{p.name}</span>
      </nav>

      <section className="hero">
        <CompanyMark name={p.name} size="lg" />
        <div className="hero__id">
          <h1>{p.name}</h1>
          <p className="hero__meta">
            {/* Les champs absents d'un jeu de données importé sont omis */}
            {[
              p.segment,
              p.activity,
              p.country,
              p.city,
              p.size + (p.revenue ? ` (CA estimé ${p.revenue})` : ''),
              `Portée ${p.reach.toLowerCase()}`,
              p.website,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p className="hero__why">
            <b>Pourquoi maintenant :</b> {p.why}
          </p>
        </div>
        <div className="hero__score">
          <ScoreRing score={p.score} />
          <p className="hero__rank">
            {p.score.rank === 1 ? '1er' : `${p.score.rank}e`} sur{' '}
            {all?.length ?? '…'}
          </p>
          <Trend value={p.score.trend ?? 0} />
          <dl className="hero__axes">
            {[potential, opportunity, access].map((a, i) => (
              <div key={a.label}>
                <dt>
                  <span className={`dot axis-${i}`} aria-hidden="true"></span>
                  {a.label}
                </dt>
                <dd>
                  {a.value}/{a.max}
                </dd>
              </div>
            ))}
          </dl>
          <ScorePopover
            score={p.score}
            total={all?.length ?? 0}
            company={{
              size:
                { GE: 'Grand groupe', ETI: 'ETI', PME: 'PME' }[p.size] ??
                p.size,
              revenue: p.revenue,
              growth: p.signals.find(
                (s) => s.kind === 'Expansion' || s.kind === 'Levée de fonds',
              )?.summary,
            }}
          />
        </div>
      </section>

      <div className="actions">
        {contact && <ContactMenu contact={contact} />}
        <button
          type="button"
          className="btn"
          onClick={prepare}
          data-tuto="preparer"
        >
          Préparer l’appel
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => notify('La planification arrive bientôt')}
        >
          Planifier un échange
        </button>
        {/* Relance la visite de la fiche, même déjà vue */}
        <button
          type="button"
          className="actions__visite"
          onClick={() => setParams({ tutoriel: '' }, { replace: true })}
        >
          <Mascotte size={22} className="mascotte--fixe" />
          Visite avec {MASCOTTE}
        </button>
      </div>

      <div className="detail">
        <div className="detail__main">
          <section
            ref={recapRef}
            id="recap-bloc"
            tabIndex={-1}
            className={`panel${flash ? ' is-flash' : ''}`}
            aria-labelledby="recap"
            aria-busy={writing}
          >
            <div className="panel__head">
              <h2 id="recap">À retenir avant votre rendez-vous</h2>
              <span className="tag tag--accent">
                {ficheLabel(p.fiche, p.score.sources)}
              </span>
              {SOURCE === 'api' && (
                <button
                  type="button"
                  className="link"
                  data-tuto="regenerer"
                  disabled={writing || iaWaiting}
                  title={ia && !ia.ready ? ia.detail : undefined}
                  onClick={regenerate}
                >
                  {writing
                    ? `${iaName[0].toUpperCase()}${iaName.slice(1)} rédige… (jusqu’à 2 min)`
                    : ia && !ia.ready
                      ? waitLabel(ia)
                      : 'Régénérer avec l’IA'}
                </button>
              )}
            </div>
            {p.takeaways.length ? (
              <ol className="takeaways">
                {p.takeaways.map((t, i) => (
                  <li
                    key={t.text}
                    className={isLinked(i + 1) ? 'is-linked' : undefined}
                  >
                    <span className="num" aria-hidden="true">
                      {i + 1}
                    </span>
                    <div>
                      <p>
                        <RichText text={t.text} />
                      </p>
                      <small className="muted">Source : {t.source}</small>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">
                Pas encore de synthèse pour ce prospect : les sources sont en
                cours d’analyse.
              </p>
            )}
            <Signaler />
          </section>

          {p.questions.length > 0 && (
            <section
              className="panel"
              aria-labelledby="questions"
              data-tuto="questions"
            >
              <h2 id="questions">Questions à poser</h2>
              <p className="muted small">
                Pour faire émerger les besoins implicites
              </p>
              <ul className="questions">
                {p.questions.map((q) => (
                  <li
                    key={q.text}
                    tabIndex={0}
                    onMouseEnter={() => setLinked(q.links)}
                    onMouseLeave={() => setLinked(null)}
                    onFocus={() => setLinked(q.links)}
                    onBlur={() => setLinked(null)}
                  >
                    <q>{q.text}</q>
                    <small>{linkLabel(q.links)}</small>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="detail__side">
          <section
            id="interlocuteurs-bloc"
            className={`panel${linked === 'contacts' ? ' is-linked' : ''}`}
            aria-labelledby="interlocuteurs"
          >
            <h2 id="interlocuteurs">Interlocuteurs</h2>
            {p.contacts.length ? (
              <ul className="contacts">
                {p.contacts.map((c) => (
                  <li key={c.name}>
                    <span className="avatar" aria-hidden="true"></span>
                    <div>
                      <p className="contacts__name">
                        <b>{c.name}</b>
                      </p>
                      {c.recommended && (
                        <span className="tag tag--accent">Recommandé</span>
                      )}
                      <p>
                        {c.role}
                        {c.since && ` · ${c.since}`}
                      </p>
                      <small className="muted">
                        Rôle dans l’achat : {c.buyingRole}
                      </small>
                      {c.why && (
                        <small className="muted">Pourquoi : {c.why}</small>
                      )}
                      <div className="contacts__actions">
                        <a
                          className="btn btn--sm"
                          href={`mailto:${c.email}`}
                          title={c.email}
                          aria-label={`Écrire à ${c.name} (${c.email})`}
                        >
                          <ContactIcon d={contactIcon.mail} />
                          E-mail
                        </a>
                        {c.phone && (
                          <a
                            className="btn btn--sm"
                            href={`tel:${c.phone.replace(/\s/g, '')}`}
                            title={c.phone}
                            aria-label={`Appeler ${c.name} (${c.phone})`}
                          >
                            <ContactIcon d={contactIcon.phone} />
                            Appeler
                          </a>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Aucun interlocuteur identifié.</p>
            )}
            <p className="panel__foot">
              Coordonnées professionnelles uniquement · sources publiques
            </p>
          </section>

          <section
            className="panel"
            aria-labelledby="historique"
            data-tuto="historique"
          >
            <h2 id="historique">Historique Givaudan</h2>
            <p>{p.history}</p>
          </section>
        </aside>
      </div>
      {tuto && (
        <Tutoriel
          key={p.id}
          etapes={etapesFiche(p, all?.length ?? 0, presenter)}
          onFin={finTuto}
          finLabel={`Merci ${MASCOTTE} !`}
        />
      )}
    </main>
  );
}
