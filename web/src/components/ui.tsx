import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import type { ScoreDetail } from '../types';
import { SEUILS, temperature, TEMPERATURE_LABEL } from '../lib/score';

// Ferme un panneau (popover, menu) sur Échap ou sur un clic en dehors.
// Échap rend le focus au bouton qui l'a ouvert.
export function useDismiss(
  open: boolean,
  close: () => void,
  refs: RefObject<HTMLElement | null>[],
  trigger: RefObject<HTMLElement | null>,
) {
  // Dernières valeurs, lues par les écouteurs sans les rebrancher à chaque rendu
  const latest = useRef({ close, refs, trigger });
  useEffect(() => {
    latest.current = { close, refs, trigger };
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      latest.current.close();
      latest.current.trigger.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      const inside = latest.current.refs.some((r) =>
        r.current?.contains(target),
      );
      if (!inside) latest.current.close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);
}

// Texte avec **gras**, utilisé par la synthèse « À retenir »
export function RichText({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(\*\*[^*]+\*\*)/)
        .map((part, i) =>
          part.startsWith('**') ? (
            <strong key={i}>{part.slice(2, -2)}</strong>
          ) : (
            part
          ),
        )}
    </>
  );
}

// Anneau du score, un arc par critère (3 ou 5 selon le jeu de données), chacun
// de la longueur de ses points sur 100. Il se remplit à l'arrivée sur la fiche.
// Survoler un arc, ou une ligne de la légende (aussi au clavier), affiche le
// détail de ce seul critère dans une bulle : pas besoin d'ouvrir tout le
// « Détail du score ».
export function ScoreRing({
  score,
  caption = '/100',
  legend = false,
}: {
  score: ScoreDetail;
  caption?: string; // sous le chiffre, ex. « sur 100 · 1er sur 15 »
  legend?: boolean; // légende des critères sous l'anneau (accueil)
}) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const gap = 1.6; // espace entre deux arcs, en points sur 100
  const [shown, setShown] = useState(false);
  const [actif, setActif] = useState<number | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const arcs = score.axes.map((axis, i) => ({
    key: axis.label,
    i,
    // l'arc commence après les points des axes précédents
    start: score.axes.slice(0, i).reduce((sum, a) => sum + a.value, 0),
    len: Math.max(0, axis.value - (axis.value > 0 ? gap : 0)),
  }));
  const axe = actif === null ? undefined : score.axes[actif];
  const survol = (i: number) => ({
    onMouseEnter: () => setActif(i),
    onMouseLeave: () => setActif(null),
  });

  return (
    <div className="ring-wrap">
      <div
        className={`ring${actif === null ? '' : ' has-actif'}`}
        role="img"
        aria-label={`Score ${score.total} sur 100 : ${score.axes
          .map((a) => `${a.label} ${a.value} sur ${a.max}`)
          .join(', ')}`}
      >
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="ring__track" cx="50" cy="50" r={r} />
          {arcs.map((a) => (
            <circle
              key={a.key}
              className={`ring__arc axis-${a.i}${actif === a.i ? ' is-actif' : ''}`}
              cx="50"
              cy="50"
              r={r}
              strokeDasharray={`${shown ? (a.len / 100) * c : 0} ${c}`}
              strokeDashoffset={-(a.start / 100) * c}
              {...survol(a.i)}
            />
          ))}
        </svg>
        <span className="ring__label" aria-hidden="true">
          <b>{score.total}</b>
          <small>{caption}</small>
        </span>
      </div>

      {legend && (
        <ul className="ring__legende">
          {score.axes.map((a, i) => (
            <li
              key={a.label}
              tabIndex={0}
              className={actif === i ? 'is-actif' : undefined}
              aria-describedby={actif === i ? 'ring-bulle' : undefined}
              onFocus={() => setActif(i)}
              onBlur={() => setActif(null)}
              {...survol(i)}
            >
              <span className={`dot axis-${i}`} aria-hidden="true"></span>
              {a.label} {a.value}/{a.max}
            </li>
          ))}
        </ul>
      )}

      {axe && actif !== null && (
        <div
          id="ring-bulle"
          className={`ring__bulle axis--${actif}`}
          role="tooltip"
        >
          <p className="ring__bulle-titre">
            <span className={`dot axis-${actif}`} aria-hidden="true"></span>
            {axe.label}
            <b>
              {axe.value}/{axe.max}
            </b>
          </p>
          <ul>
            {axe.items.map((it) => (
              <li key={it.label}>
                <span>{it.label}</span>
                <Meter value={it.value} max={it.max} label={it.label} />
                <b>
                  {it.value}/{it.max}
                </b>
              </li>
            ))}
          </ul>
          {axe.notes?.[0] && <p className="ring__bulle-note">{axe.notes[0]}</p>}
        </div>
      )}
    </div>
  );
}

// Barre tricolore du score, utilisée dans les listes
export function ScoreBars({ score }: { score: ScoreDetail }) {
  return (
    <span className="bars" aria-hidden="true">
      {score.axes.map((a, i) => (
        <i
          key={a.label}
          className={`axis-${i}`}
          style={{ flexBasis: `${a.value}%` }}
        ></i>
      ))}
    </span>
  );
}

// Barre de progression d'un critère du score
export function Meter({
  value,
  max,
  label,
}: {
  value: number;
  max: number;
  label: string;
}) {
  return (
    <span
      className="meter"
      role="meter"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
    >
      <i style={{ width: `${(value / max) * 100}%` }}></i>
    </span>
  );
}

// Notifications discrètes en bas de l'écran, lues par les lecteurs d'écran
const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string }>();
  const notify = useCallback(
    (message: string) => setToast({ id: Date.now(), message }),
    [],
  );
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(undefined), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="toast-zone" role="status" aria-live="polite">
        {toast && (
          <div key={toast.id} className="toast">
            {toast.message}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function Loading({
  children = 'Chargement…',
}: {
  children?: ReactNode;
}) {
  return (
    <p className="loading muted" role="status">
      <span className="spinner" aria-hidden="true"></span>
      {children}
    </p>
  );
}

export function LoadError({ error }: { error: Error }) {
  return (
    <p className="muted" role="alert">
      Impossible de charger les données : {error.message}. Le service IA est-il
      lancé sur le port 8000 ?
    </p>
  );
}

// Score d'une ligne de liste : une pastille dont la couleur dit le palier
// (à prioriser, à suivre, en veille). Le palier est aussi dans l'infobulle et
// le nom accessible, pas seulement dans la couleur.
export function ScorePill({ score }: { score: ScoreDetail }) {
  const temp = temperature(score.total);
  const palier = TEMPERATURE_LABEL[temp].toLowerCase();
  return (
    <span
      className={`score-pill score-pill--${temp}`}
      title={`Score ${score.total}/100 : ${palier}`}
      aria-label={`Score ${score.total} sur 100, ${palier}`}
    >
      {score.total}
    </span>
  );
}

// Légende des pastilles, sous la liste des prospects
export function ScoreLegend() {
  return (
    <p className="legend">
      <span>Score /100 :</span>
      <span className="legend__item">
        <span className="score-pill score-pill--chaud">{SEUILS.chaud}+</span>
        {TEMPERATURE_LABEL.chaud.toLowerCase()}
      </span>
      <span className="legend__item">
        <span className="score-pill score-pill--tiede">
          {SEUILS.tiede}–{SEUILS.chaud - 1}
        </span>
        {TEMPERATURE_LABEL.tiede.toLowerCase()}
      </span>
      <span className="legend__item">
        <span className="score-pill score-pill--froid">
          &lt; {SEUILS.tiede}
        </span>
        {TEMPERATURE_LABEL.froid.toLowerCase()}
      </span>
    </p>
  );
}

// Source d'une information : un lien qui s'ouvre dans un nouvel onglet quand
// l'adresse est connue (jeu de l'équipe Data), sinon du texte simple, pour ne
// pas faire croire à un lien
export function Source({
  label,
  url,
  className,
}: {
  label: string;
  url?: string;
  className?: string;
}) {
  if (!url) return <span className={className}>{label}</span>;
  return (
    <a
      className={`source-lien ${className ?? ''}`}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={`Ouvrir la source : ${url}`}
    >
      {label}
      <span aria-hidden="true"> ↗</span>
      <span className="sr"> (nouvel onglet)</span>
    </a>
  );
}

// Type de projet et alerte budget (jeu de l'équipe Data), à côté du statut
export function ProjetTags({
  projectType,
  budgetAlert,
}: {
  projectType?: string;
  budgetAlert?: boolean;
}) {
  return (
    <>
      {projectType && (
        <span className="projet" title="Type de projet, déduit du score">
          {projectType}
        </span>
      )}
      {budgetAlert && (
        <span className="projet projet--alerte">Budget arôme à valider</span>
      )}
    </>
  );
}

// Pavé à l'initiale de l'entreprise, en attendant les logos
export function CompanyMark({
  name,
  size = 'sm',
}: {
  name: string;
  size?: 'sm' | 'lg';
}) {
  return (
    <span className={`mark mark--${size}`} aria-hidden="true">
      {name.trim()[0]?.toUpperCase()}
    </span>
  );
}
