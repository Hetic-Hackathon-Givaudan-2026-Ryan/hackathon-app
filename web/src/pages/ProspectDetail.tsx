import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import type { Contact, FicheInfo, Prospect, SalesUser } from '../types';
import {
  getIaStatus,
  getProspect,
  getCurrentUser,
  getProspects,
  regenerateFiche,
  SOURCE,
  type IaStatus,
} from '../data/api';
import { longDate } from '../lib/format';
import { questionsPrep, zonesOmbre, type Base } from '../lib/preparation';
import { historiqueCourt, statut, STATUT_LABEL } from '../lib/statut';
import { nomContact, nomInconnu, tailleLabel } from '../lib/taille';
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
  ProjetTags,
  ScoreRing,
  Source,
  useDismiss,
  useToast,
} from '../components/ui';

// Fiche prospect de la maquette v3 : un en-tête (pourquoi maintenant, score,
// contacter), puis trois onglets. Le panneau latéral détaille un interlocuteur.
type Onglet = 'signaux' | 'preparation' | 'interlocuteurs';

// #preparation (bouton « Préparer le rendez-vous » de l'accueil) et
// #interlocuteurs (copilote) ouvrent directement le bon onglet
const ongletDe = (hash: string): Onglet =>
  hash === '#interlocuteurs'
    ? 'interlocuteurs'
    : hash === '#preparation' || hash === '#recap'
      ? 'preparation'
      : 'signaux';

// Date et origine de l'analyse, sous les onglets
function ficheLabel(fiche: FicheInfo | undefined, sources: number) {
  const suite = `à partir de ${sources} sources · synthèse IA à vérifier avant le rendez-vous`;
  if (!fiche || fiche.model.startsWith('maquette')) return `Analyse ${suite}`;
  const d = new Date(fiche.createdAt);
  const jour = d.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  });
  const heure = d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${fiche.origin === 'regeneration' ? 'Analyse actualisée' : 'Analyse'} du ${jour} à ${heure}, ${suite}`;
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
    ? 'Actualisation désactivée (démo)'
    : ia.state === 'telechargement'
      ? `Modèle IA en téléchargement… ${ia.progress ?? 0} %`
      : ia.state === 'chargement'
        ? 'Modèle IA en cours de chargement…'
        : 'IA en cours de démarrage…';

// Icône au trait du bouton « Actualiser l’analyse », 14 px, dans la couleur du texte
const contactIcon = {
  refresh: 'M16 10a6 6 0 1 1-1.8-4.3M16 3v4h-4',
};
const Icon = ({ d }: { d: string }) => (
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
// arrive ici sans être passé par l'accueil. Les blocs absents (pas
// d'interlocuteur, actualisation sans l'API) sont retirés.
function etapesFiche(p: Prospect, total: number, presenter: boolean): Etape[] {
  const rang = p.score.rank === 1 ? '1er' : `${p.score.rank}e`;
  const contact = p.contacts.find((c) => c.recommended) ?? p.contacts[0];
  const etapes: (Etape | false)[] = [
    presenter && {
      titre: 'Bienvenue !',
      texte: `Oh, une nouvelle tête ! Quel plaisir de vous rencontrer. Moi, c’est ${MASCOTTE}, une petite goutte d’essence. Je vous fais découvrir la fiche de ${p.name} ?`,
      suivant: 'Avec plaisir',
    },
    {
      cible: '.fiche__why',
      titre: 'Pourquoi maintenant',
      texte:
        'Tout commence ici : la bonne raison de l’appeler cette semaine, avec sa source. Glissez-la dès votre première phrase, ça fait toujours son effet !',
    },
    {
      cible: '.fiche__score .ring',
      titre: `Son score : ${p.score.total}/100`,
      texte: `${rang} sur ${total || 'tous les'} prospects. Une couleur par ingrédient : ${p.score.axes
        .map((a) => `${a.label.split(',')[0]} (${a.value}/${a.max})`)
        .join(', ')}.`,
    },
    {
      cible: '.score-pop__trigger',
      titre: 'Les coulisses du score',
      texte:
        'Curieux de savoir comment je compte ? Tout le détail est ici, point par point.',
    },
    !!contact && {
      cible: '.fiche__actions',
      titre: 'Passer à l’action',
      texte: `Quand le moment est venu, un clic sur « Contacter ${nomContact(contact)} » et vous avez tout sous la main : ses coordonnées et pourquoi c’est la bonne personne.`,
    },
    {
      cible: '#onglet-signaux',
      titre: 'Ce qui bouge chez lui',
      texte:
        'Les signaux récents, du plus marquant au plus ancien, chacun avec sa source.',
    },
    {
      cible: '#onglet-preparation',
      titre: 'Préparer le rendez-vous',
      texte:
        'L’essentiel à retenir, puis les bonnes questions à poser. Cochez-les au fil de l’échange : je compte pour vous.',
    },
    p.contacts.length > 0 && {
      cible: '#onglet-interlocuteurs',
      titre: 'Qui appeler ?',
      texte:
        'Les personnes à connaître et leur rôle dans la décision, avec l’historique de Givaudan. Le badge « Recommandé » ? C’est par elle que je commencerais.',
    },
    SOURCE === 'api' && {
      cible: '[data-tuto="regenerer"]',
      titre: 'Une analyse toute fraîche',
      texte:
        'Du nouveau chez ce prospect ? Un clic ici et je vous prépare une analyse à jour.',
    },
    {
      cible: '[data-tuto="signaler"]',
      titre: 'Une erreur ?',
      texte:
        'Si une information vous semble fausse ou dépassée, dites-le ici. Je vous souhaite un excellent rendez-vous !',
    },
  ];
  return etapes.filter((e): e is Etape => !!e);
}

// « Signaler une erreur » : dire ce qui ne va pas dans la fiche, en un choix
// et un mot
const RAISONS = [
  'Information obsolète',
  'Source incorrecte / hallucination',
  'Mauvais interlocuteur',
  'Offre Givaudan inadaptée',
  'Autre',
];

// Fiches signalées, gardées dans le navigateur (aucun back-office branché) :
// elles restent marquées « En cours de révision »
const CLE_REVISIONS = 'copilote.revisions';
function lireRevisions(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(CLE_REVISIONS) ?? '{}');
  } catch {
    return {};
  }
}

function Signaler({
  onFermer,
  onEnvoye,
}: {
  onFermer: () => void;
  onEnvoye: (raison: string) => void;
}) {
  const notify = useToast();
  const [raison, setRaison] = useState('');
  const [detail, setDetail] = useState('');
  const [erreur, setErreur] = useState(false);

  return (
    <form
      className="signaler"
      onSubmit={(e) => {
        e.preventDefault();
        if (!raison) {
          setErreur(true);
          return;
        }
        notify(
          'Signalement enregistré — merci, cela améliore la pertinence de l’outil',
        );
        onEnvoye(raison);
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
        <button type="button" className="btn" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="btn btn--primary">
          Envoyer
        </button>
      </div>
    </form>
  );
}

// Notes CRM prises depuis le panneau d'un interlocuteur. La démo n'a pas de
// CRM branché : elles restent dans ce navigateur.
interface NoteCrm {
  texte: string;
  date: string; // ISO
}
const cleNotes = (prospectId: string, contact: Contact) =>
  `copilote.notes.${prospectId}.${contact.email}`;
function lireNotes(cle: string): NoteCrm[] {
  try {
    return JSON.parse(localStorage.getItem(cle) ?? '[]') as NoteCrm[];
  } catch {
    return [];
  }
}

// Brouillon d'e-mail : une prise de contact courte qui reprend le
// « Pourquoi maintenant ». Le commercial le relit avant de l'envoyer.
function brouillon(p: Prospect, contact: Contact, moi?: SalesUser) {
  const bonjour = nomInconnu(contact.name)
    ? 'Bonjour,'
    : `Bonjour ${contact.name.split(' ')[0]},`;
  const why = p.why.charAt(0).toLowerCase() + p.why.slice(1).replace(/\.$/, '');
  const signature = moi
    ? `${moi.firstName} ${moi.lastName}${moi.role ? `\n${moi.role} · Givaudan` : '\nGivaudan'}`
    : 'Givaudan';
  return {
    objet: `Givaudan × ${p.name} : échange sur vos projets`,
    corps: `${bonjour}\n\nJ’ai vu que ${p.name} ${why}. Chez Givaudan, nous accompagnons ce type de projet, de la formulation au lancement.\n\nSeriez-vous disponible pour un échange de 20 minutes dans les prochaines semaines ?\n\nBien à vous,\n${signature}`,
  };
}

// Panneau latéral d'un interlocuteur (maquette v3) : coordonnées, source,
// échanges, pourquoi le contacter, puis « Rédiger un e-mail » et « Ajouter
// une note CRM ». Échap, la croix ou un clic à côté le ferment.
function PanneauContact({
  contact,
  prospect: p,
  echanges,
  onFermer,
}: {
  contact: Contact;
  prospect: Prospect;
  echanges: string; // historique avec Givaudan, en quelques mots
  onFermer: () => void;
}) {
  const panneau = useRef<HTMLElement>(null);
  const fermer = useRef<HTMLButtonElement>(null);
  const notify = useToast();
  const { data: moi } = useData('user', getCurrentUser);
  const [mode, setMode] = useState<'' | 'email' | 'note'>('');
  const cle = cleNotes(p.id, contact);
  const [notes, setNotes] = useState<NoteCrm[]>(() => lireNotes(cle));
  const [note, setNote] = useState('');
  const [mail, setMail] = useState(() => brouillon(p, contact));
  useDismiss(true, onFermer, [panneau], fermer);
  useEffect(() => fermer.current?.focus(), []);

  const ouvrirEmail = () => {
    setMail(brouillon(p, contact, moi));
    setMode(mode === 'email' ? '' : 'email');
  };

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(`${mail.objet}\n\n${mail.corps}`);
      notify('E-mail copié');
    } catch {
      notify('Copie impossible : sélectionnez le texte');
    }
  };

  const enregistrer = () => {
    const texte = note.trim();
    if (!texte) return;
    const suivantes = [{ texte, date: new Date().toISOString() }, ...notes];
    setNotes(suivantes);
    try {
      localStorage.setItem(cle, JSON.stringify(suivantes));
    } catch {
      // stockage bloqué : la note reste affichée le temps de la visite
    }
    setNote('');
    setMode('');
    notify(`Note ajoutée pour ${nomContact(contact)}`);
  };

  // La source de l'interlocuteur est en fin de « why » dans le jeu de l'équipe
  // data (« … Source : Annuaire des entreprises (INSEE). ») : on la sépare
  const [pourquoi, source] = (() => {
    const m = (contact.why ?? '').match(/^(.*?)\s*Source\s*:\s*(.+?)\.?$/s);
    return m ? [m[1], m[2]] : [contact.why ?? '', 'Sources publiques'];
  })();

  const echangesAffiches = notes.length
    ? `${notes.length} note${notes.length > 1 ? 's' : ''} dans le CRM`
    : echanges;

  // Rendu dans <body> : l'animation d'entrée de la page créerait sinon un
  // cadre qui enferme le panneau
  return createPortal(
    <div className="tiroir__fond">
      <aside
        ref={panneau}
        className="tiroir"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tiroir-nom"
      >
        <div className="tiroir__head">
          <div>
            <p className="tiroir__sur">Interlocuteur · {p.name}</p>
            <h2 id="tiroir-nom">{nomContact(contact)}</h2>
          </div>
          <button
            ref={fermer}
            type="button"
            className="tiroir__fermer"
            aria-label="Fermer"
            onClick={onFermer}
          >
            ×
          </button>
        </div>
        <p className="tiroir__role">
          {nomInconnu(contact.name) ? 'Nom à identifier' : contact.role}
          {contact.since && ` · ${contact.since}`}
        </p>
        <dl className="tiroir__infos">
          <div>
            <dt>Rôle dans l’achat</dt>
            <dd>{contact.buyingRole}</dd>
          </div>
          <div>
            <dt>Email pro</dt>
            <dd>{contact.email || 'Non communiqué'}</dd>
          </div>
          <div>
            <dt>Source</dt>
            <dd className="tiroir__source">{source}</dd>
          </div>
          <div>
            <dt>Échanges</dt>
            <dd>{echangesAffiches}</dd>
          </div>
        </dl>
        {pourquoi && (
          <div className="tiroir__pourquoi">
            <b>Pourquoi prendre contact</b>
            <p>{pourquoi}</p>
          </div>
        )}
        <div className="tiroir__actions">
          <button
            type="button"
            className="btn btn--primary"
            disabled={!contact.email}
            title={contact.email ? undefined : 'Adresse e-mail non communiquée'}
            aria-expanded={mode === 'email'}
            onClick={ouvrirEmail}
          >
            Rédiger un email
          </button>
          <button
            type="button"
            className="btn"
            aria-expanded={mode === 'note'}
            onClick={() => setMode(mode === 'note' ? '' : 'note')}
          >
            Ajouter une note CRM
          </button>
        </div>

        {mode === 'email' && (
          <div className="tiroir__form">
            <p className="tiroir__a">À : {contact.email}</p>
            <label>
              Objet
              <input
                value={mail.objet}
                onChange={(e) => setMail({ ...mail, objet: e.target.value })}
              />
            </label>
            <label>
              Message
              <textarea
                rows={10}
                value={mail.corps}
                onChange={(e) => setMail({ ...mail, corps: e.target.value })}
              />
            </label>
            <div className="tiroir__actions">
              <a
                className="btn btn--primary"
                href={`mailto:${contact.email}?subject=${encodeURIComponent(mail.objet)}&body=${encodeURIComponent(mail.corps)}`}
              >
                Ouvrir dans ma messagerie
              </a>
              <button type="button" className="btn" onClick={copier}>
                Copier
              </button>
            </div>
          </div>
        )}

        {mode === 'note' && (
          <form
            className="tiroir__form"
            onSubmit={(e) => {
              e.preventDefault();
              enregistrer();
            }}
          >
            <label>
              Note sur {nomContact(contact)}
              <textarea
                rows={4}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex. : appelée le 3 déc., rappeler après le salon"
              />
            </label>
            <div className="tiroir__actions">
              <button
                type="submit"
                className="btn btn--primary"
                disabled={!note.trim()}
              >
                Enregistrer la note
              </button>
              <button type="button" className="btn" onClick={() => setMode('')}>
                Annuler
              </button>
            </div>
          </form>
        )}

        {notes.length > 0 && (
          <section className="tiroir__notes" aria-labelledby="notes-crm">
            <h3 id="notes-crm">Notes CRM</h3>
            <ul>
              {notes.map((n) => (
                <li key={n.date}>
                  <small>{longDate(n.date)}</small>
                  <p>{n.texte}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>,
    document.body,
  );
}

// Étiquette « Basée sur » d'une question. Au survol ou au clavier, une
// infobulle rappelle le signal, la zone d'ombre ou le point d'origine, sans
// changer d'onglet.
function BaseTag({ base, p }: { base: Base; p: Prospect }) {
  const reco = p.contacts.find((c) => c.recommended) ?? p.contacts[0];
  let label: string, titre: string, texte: string;
  switch (base.type) {
    case 'signal':
      label = `Signal · ${base.signal.kind}`;
      titre = `${base.signal.kind} · ${longDate(base.signal.date)}`;
      texte = `${base.signal.summary} (${base.signal.source})`;
      break;
    case 'zone':
      label = `Zone d’ombre · ${base.zone.sujet}`;
      titre = base.zone.sujet;
      texte =
        base.zone.texte.charAt(0).toUpperCase() + base.zone.texte.slice(1);
      break;
    case 'contacts':
      label = 'Interlocuteurs';
      titre = 'Interlocuteurs';
      texte = reco
        ? `À poser de préférence à ${nomContact(reco)}${nomInconnu(reco.name) ? '' : ` (${reco.role})`}.`
        : 'Aucun interlocuteur identifié.';
      break;
    default:
      label = `À retenir · ${base.n}`;
      titre = label;
      texte = (p.takeaways[base.n - 1]?.text ?? '').replace(/\*\*/g, '');
  }
  return (
    <span
      className={`base${base.type === 'zone' ? ' base--zone' : ''}`}
      tabIndex={0}
    >
      {label}
      <span className="infobulle" role="tooltip">
        <b>{titre}</b>
        {texte}
      </span>
    </span>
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
  const { hash } = useLocation();
  const [onglet, setOnglet] = useState<Onglet>(() => ongletDe(hash));
  // Lien vers un autre onglet depuis la même fiche : on suit l'adresse
  const [hashVu, setHashVu] = useState(hash);
  if (hash !== hashVu) {
    setHashVu(hash);
    if (hash) setOnglet(ongletDe(hash));
  }
  const [posees, setPosees] = useState<Set<string>>(() => new Set());
  const [signaler, setSignaler] = useState(false);
  const [revisions, setRevisions] = useState(lireRevisions);
  const [panneau, setPanneau] = useState<Contact | null>(null);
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
  const signal = p.signals[0];
  const s = statut(p);
  const total = all?.length ?? 0;

  // OpenRouter ou autre API distante : l'IA n'est plus « locale »
  const iaName = ia?.provider === 'openai' ? 'l’IA' : 'l’IA locale';

  const regenerate = async () => {
    setWriting(true);
    try {
      const res = await regenerateFiche(p.id);
      setRegenerated(res.prospect);
      notify(
        res.status === 'regeneree'
          ? `Analyse actualisée par ${iaName}`
          : `L’IA n’a pas pu actualiser l’analyse (${res.reason}) : analyse actuelle conservée`,
      );
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Actualisation impossible');
    } finally {
      setWriting(false);
    }
  };

  const basculer = (q: string) =>
    setPosees((prev) => {
      const next = new Set(prev);
      if (next.has(q)) next.delete(q);
      else next.add(q);
      return next;
    });

  const zones = zonesOmbre(p);
  const questions = questionsPrep(p);

  const onglets: { id: Onglet; label: string; n: number }[] = [
    { id: 'signaux', label: 'Signaux récents', n: p.signals.length },
    {
      id: 'preparation',
      label: 'Préparation au RDV',
      n: questions.length,
    },
    {
      id: 'interlocuteurs',
      label: 'Interlocuteurs',
      n: p.contacts.length,
    },
  ];

  // Flèches gauche et droite entre les onglets (motif ARIA « tabs »)
  const clavier = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = onglets.findIndex((o) => o.id === onglet);
    const j =
      (i + (e.key === 'ArrowRight' ? 1 : onglets.length - 1)) % onglets.length;
    setOnglet(onglets[j].id);
    document.getElementById(`onglet-${onglets[j].id}`)?.focus();
  };

  return (
    <main className="page fiche">
      <div className="fiche__top">
        <nav className="crumbs" aria-label="Fil d’Ariane">
          <Link to="/prospects">Prospects</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">{p.name}</span>
        </nav>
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

      <section className="fiche__hero" aria-labelledby="fiche-nom">
        <div>
          <div className="priorite__titre">
            <CompanyMark name={p.name} size="lg" />
            <div>
              <h1 id="fiche-nom">{p.name}</h1>
              <p className="priorite__meta">
                {/* Les champs absents d'un jeu de données importé sont omis */}
                {[
                  p.brands && `Marques : ${p.brands}`,
                  [p.city, p.country].filter(Boolean).join(', '),
                  p.size,
                  p.headcount,
                  p.revenue && `CA estimé ${p.revenue}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                <span className={`statut statut--${s}`}>{STATUT_LABEL[s]}</span>
                <ProjetTags
                  projectType={p.projectType}
                  budgetAlert={p.budgetAlert}
                />
                {p.officialUrl && (
                  <Source label="Fiche officielle" url={p.officialUrl} />
                )}
              </p>
            </div>
          </div>
          <div className="fiche__why">
            <p className="fiche__why-titre">
              <span className="pulse" aria-hidden="true"></span>
              Pourquoi maintenant
            </p>
            <p>
              {p.why.charAt(0).toUpperCase() +
                p.why.slice(1).replace(/\.?$/, '.')}
            </p>
            {signal && (
              <p className="priorite__source">
                Source : <Source label={signal.source} url={signal.url} /> ·{' '}
                {longDate(signal.date)}
              </p>
            )}
          </div>
          <div className="fiche__actions">
            {contact && (
              <button
                type="button"
                className="btn btn--primary btn--rond"
                onClick={() => setPanneau(contact)}
              >
                Contacter {nomContact(contact)} →
              </button>
            )}
            <button
              type="button"
              className="btn btn--rond"
              onClick={() => notify('La planification arrive bientôt')}
            >
              Planifier un échange
            </button>
          </div>
        </div>
        <div className="fiche__score">
          <ScoreRing
            score={p.score}
            caption={`sur 100 · ${p.score.rank === 1 ? '1er' : `${p.score.rank}e`} sur ${total || '…'}`}
          />
          <ScorePopover
            score={p.score}
            total={total}
            company={{
              size: tailleLabel(p.size),
              revenue: p.revenue,
              growth: p.signals.find(
                (x) => x.kind === 'Expansion' || x.kind === 'Levée de fonds',
              )?.summary,
            }}
          />
        </div>
      </section>

      <div className="onglets">
        <div
          className="onglets__liste"
          role="tablist"
          aria-label="Sections de la fiche"
          onKeyDown={clavier}
        >
          {onglets.map((o) => (
            <button
              key={o.id}
              id={`onglet-${o.id}`}
              type="button"
              role="tab"
              aria-selected={onglet === o.id}
              aria-controls={`panneau-${o.id}`}
              tabIndex={onglet === o.id ? 0 : -1}
              onClick={() => setOnglet(o.id)}
            >
              {o.label}
              <small>{o.n}</small>
            </button>
          ))}
        </div>
        <div className="onglets__actions">
          {SOURCE === 'api' && (
            <button
              type="button"
              className="btn btn--rond"
              data-tuto="regenerer"
              disabled={writing || iaWaiting}
              title={ia && !ia.ready ? ia.detail : undefined}
              onClick={regenerate}
            >
              <Icon d={contactIcon.refresh} />
              {writing
                ? `${iaName[0].toUpperCase()}${iaName.slice(1)} analyse… (jusqu’à 2 min)`
                : ia && !ia.ready
                  ? waitLabel(ia)
                  : 'Actualiser l’analyse'}
            </button>
          )}
          <button
            type="button"
            className="btn btn--rond"
            data-tuto="signaler"
            aria-expanded={signaler}
            onClick={() => setSignaler(!signaler)}
          >
            Signaler une erreur
          </button>
        </div>
      </div>
      <p
        className="fiche__analyse"
        title={p.fiche ? `Modèle : ${p.fiche.model}` : undefined}
      >
        {ficheLabel(p.fiche, p.score.sources)}
        {revisions[p.id] && (
          <span
            className="tag tag--accent revision"
            title={`Signalé : ${revisions[p.id]}`}
          >
            En cours de révision
          </span>
        )}
      </p>
      {signaler && (
        <Signaler
          onFermer={() => setSignaler(false)}
          onEnvoye={(raison) => {
            const suivantes = { ...revisions, [p.id]: raison };
            setRevisions(suivantes);
            try {
              localStorage.setItem(CLE_REVISIONS, JSON.stringify(suivantes));
            } catch {
              // stockage bloqué : la mention reste le temps de la visite
            }
            setSignaler(false);
          }}
        />
      )}

      <div
        id={`panneau-${onglet}`}
        role="tabpanel"
        aria-labelledby={`onglet-${onglet}`}
        aria-busy={writing}
        className="fiche__panneau"
      >
        {onglet === 'signaux' &&
          (p.signals.length ? (
            <ul className="signaux">
              {p.signals.map((x) => (
                <li key={x.summary}>
                  <span className="pulse" aria-hidden="true"></span>
                  <div>
                    <p className="signaux__meta">
                      <b>{x.kind}</b> · {longDate(x.date)}
                    </p>
                    <p>{x.summary}</p>
                    <Source
                      label={x.source}
                      url={x.url}
                      className="signaux__source"
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Aucun signal récent pour ce prospect.</p>
          ))}

        {onglet === 'preparation' && (
          <>
            <section className="zones" aria-labelledby="zones">
              <h2 id="zones">Zones d’ombre à clarifier</h2>
              <p className="zones__sous">
                Ce que ni le CRM ni les sources ne disent.
              </p>
              <ul>
                {zones.map((z) => (
                  <li key={z.sujet}>
                    <span className="zones__q" aria-hidden="true">
                      ?
                    </span>
                    <span>
                      <b>{z.sujet}</b> · {z.texte}
                      {z.detail && (
                        <small className="zones__detail"> ({z.detail})</small>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="bloc" aria-labelledby="questions">
              <div className="bloc__head">
                <h2 id="questions">Questions à poser</h2>
                <span className="muted small" aria-live="polite">
                  {posees.size} / {questions.length} posées
                </span>
              </div>
              <ul className="questions">
                {questions.map((q) => (
                  <li
                    key={q.text}
                    className={posees.has(q.text) ? 'is-posee' : undefined}
                  >
                    <label>
                      <input
                        type="checkbox"
                        checked={posees.has(q.text)}
                        onChange={() => basculer(q.text)}
                      />
                      <span>{q.text}</span>
                    </label>
                    {q.bases.length > 0 && (
                      <small>
                        Basée sur{' '}
                        {q.bases.map((b, i) => (
                          <BaseTag key={i} base={b} p={p} />
                        ))}
                      </small>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section className="bloc" aria-labelledby="recap">
              <h2 id="recap">À retenir</h2>
              {p.takeaways.length ? (
                <ol className="takeaways">
                  {p.takeaways.map((t, i) => (
                    <li key={t.text}>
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
            </section>
          </>
        )}

        {onglet === 'interlocuteurs' && (
          <div className="interlocuteurs">
            {p.contacts.length ? (
              p.contacts.map((c) => (
                <article
                  key={c.name}
                  className={`carte-contact${c.recommended ? ' is-reco' : ''}`}
                >
                  <div className="carte-contact__head">
                    <h3>{nomContact(c)}</h3>
                    {c.recommended && (
                      <span className="tag tag--accent">Recommandé</span>
                    )}
                  </div>
                  <p className="muted small">
                    {nomInconnu(c.name) ? 'Nom à identifier' : c.role} ·{' '}
                    {c.buyingRole}
                  </p>
                  {c.why && <p className="small">Pourquoi : {c.why}</p>}
                  <button
                    type="button"
                    className="link link--accent"
                    onClick={() => setPanneau(c)}
                  >
                    Voir la fiche contact →
                  </button>
                </article>
              ))
            ) : (
              <p className="muted">Aucun interlocuteur identifié.</p>
            )}
            <article className="carte-contact carte-contact--histo">
              <h3>Historique Givaudan</h3>
              <p className="small">{p.history}</p>
            </article>
          </div>
        )}
      </div>

      {panneau && (
        <PanneauContact
          contact={panneau}
          prospect={p}
          echanges={
            statut(p) === 'nouveau' ? 'Aucun dans le CRM' : historiqueCourt(p)
          }
          onFermer={() => setPanneau(null)}
        />
      )}
      {tuto && (
        <Tutoriel
          key={p.id}
          etapes={etapesFiche(p, total, presenter)}
          onFin={finTuto}
          finLabel={`Merci ${MASCOTTE} !`}
        />
      )}
    </main>
  );
}
