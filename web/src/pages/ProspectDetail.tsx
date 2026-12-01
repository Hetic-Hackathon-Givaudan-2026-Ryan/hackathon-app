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
import { dejaVu, marquerVu, TUTO } from '../lib/tutoriel';
import ScorePopover from '../components/ScorePopover';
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
      <small> · derniers échanges</small>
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

// Visite guidée de la fiche, dans l'ordre de lecture d'un commercial. Les
// blocs absents (pas de questions, pas d'interlocuteur, régénération sans
// l'API) sont retirés.
function etapesFiche(p: Prospect, total: number): Etape[] {
  const rang = p.score.rank === 1 ? '1er' : `${p.score.rank}e`;
  const etapes: (Etape | false)[] = [
    {
      cible: '.hero__why',
      titre: 'Pourquoi maintenant',
      texte:
        'La raison d’appeler cette semaine. C’est votre accroche : citez-la dès la première phrase.',
    },
    {
      cible: '.hero__score',
      titre: `Le score : ${p.score.total}/100`,
      texte: `${rang} sur ${total || 'tous les'} prospects. Trois axes : Potentiel (taille, solidité, adéquation avec l’offre), Opportunité (signaux récents) et Accessibilité (un bon interlocuteur, un lien avec Givaudan).`,
    },
    {
      cible: '.score-pop__trigger',
      titre: 'Le détail du calcul',
      texte:
        'Chaque critère avec ses points, les signaux qui comptent et leur fraîcheur. Une entreprise en croissance y est signalée.',
    },
    {
      cible: '.actions',
      titre: 'Passer à l’action',
      texte:
        'Contacter l’interlocuteur recommandé, préparer l’appel ou planifier un échange.',
    },
    {
      cible: '#recap-bloc',
      titre: 'À retenir',
      texte:
        'Les points clés pour le rendez-vous, rédigés par l’IA à partir des faits du prospect. Chacun cite sa source.',
    },
    {
      cible: '#recap-bloc .panel__head .tag',
      titre: 'À vérifier',
      texte:
        'Qui a rédigé la fiche, quand, et sur combien de sources. Relisez avant de citer un chiffre au client.',
    },
    SOURCE === 'api' && {
      cible: '[data-tuto="regenerer"]',
      titre: 'Régénérer avec l’IA',
      texte:
        'Une info a changé ? L’IA réécrit la fiche en direct (jusqu’à 2 minutes). En cas d’échec, la fiche actuelle reste affichée.',
    },
    p.questions.length > 0 && {
      cible: '[data-tuto="questions"]',
      titre: 'Questions à poser',
      texte:
        'Pour faire parler le client de ses besoins. Survolez une question : les points qu’elle exploite s’allument dans « À retenir ».',
    },
    p.contacts.length > 0 && {
      cible: '#interlocuteurs-bloc',
      titre: 'Les interlocuteurs',
      texte:
        'Qui décide, qui achète, qui influence. « Recommandé » désigne la personne à appeler en premier.',
    },
    p.contacts.length > 0 && {
      cible: '.contacts__actions',
      titre: 'Les joindre',
      texte:
        'Un clic pour écrire ou appeler. Dans la démo, les numéros sont fictifs : ils ne joignent personne.',
    },
    {
      cible: '[data-tuto="historique"]',
      titre: 'Historique Givaudan',
      texte:
        'Ce que Givaudan a déjà fait avec ce prospect : échantillons, rendez-vous, contrats. Utile pour ne pas repartir de zéro.',
    },
    {
      cible: '[data-tuto="preparer"]',
      titre: 'À vous de jouer',
      texte:
        '« Préparer l’appel » vous ramène à l’essentiel avant de décrocher. Bon rendez-vous !',
    },
  ];
  return etapes.filter((e): e is Etape => !!e);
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
            <p className="panel__foot">
              Une info est fausse ?{' '}
              <button
                type="button"
                className="link"
                onClick={() => notify('Merci, le signalement est envoyé')}
              >
                Signaler
              </button>
            </p>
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
          etapes={etapesFiche(p, all?.length ?? 0)}
          onFin={finTuto}
          finLabel="Terminer"
        />
      )}
    </main>
  );
}
