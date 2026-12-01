import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import Mascotte from './Mascotte';

// Visite guidée pour un nouvel utilisateur : la goutte se place à côté de
// chaque élément, le pointe du bras et l'explique dans une bulle. Les éléments
// sont trouvés par un sélecteur CSS. Les étapes sans élément à l'écran (menu
// replié sur téléphone, bloc absent) sont retirées par la page qui les donne ;
// à défaut, la bulle parle depuis le bas de l'écran.
//
// onFin : la visite est quittée (Plus tard, Échap) ou finie. onTermine : le
// bouton de la dernière étape, s'il fait autre chose (ouvrir une page).

export interface Etape {
  // Sans cible, la goutte se présente au centre de l'écran (accueil)
  cible?: string;
  titre: string;
  texte: ReactNode;
  suivant?: string; // libellé du bouton « Suivant » pour cette étape
}

const MASCOTTE = 72;
const MARGE = 16;
const ECART = 14; // entre l'élément et la mascotte
const BULLE = 320;
const HAUTEUR = 190; // hauteur prévue de la bulle, boutons compris

interface Place {
  cible: DOMRect;
  dessous: boolean; // sous l'élément, sinon au-dessus ou en bas de l'écran
  left: number;
  top?: number;
  bottom?: number;
  angle: number;
}

const visible = (el: Element | null): el is HTMLElement => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  // Hors de la largeur de l'écran (menu replié sur téléphone) : pas affiché
  return (
    r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth
  );
};

function placer(el: HTMLElement): Place {
  const r = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const largeur = Math.min(BULLE, vw - 2 * MARGE - MASCOTTE) + MASCOTTE;
  const left = Math.max(MARGE, Math.min(r.left + 8, vw - largeur - MARGE));

  // Sous l'élément si la bulle y tient, sinon au-dessus ; un élément trop
  // grand pour l'un et l'autre (carte sur téléphone) : en bas de l'écran,
  // par-dessus l'élément
  const dessous = r.bottom + ECART + HAUTEUR <= vh;
  const dessus = !dessous && r.top - ECART - HAUTEUR >= 0;
  const bottom = dessus ? vh - r.top + ECART : MARGE;

  // Centre de la mascotte, puis le point de l'élément le plus proche d'elle
  // (son centre si la mascotte est posée dessus)
  const cx = left + MASCOTTE / 2;
  const cy = dessous
    ? r.bottom + ECART + MASCOTTE / 2
    : vh - bottom - MASCOTTE / 2;
  const dedans = cx > r.left && cx < r.right && cy > r.top && cy < r.bottom;
  const px = dedans
    ? r.left + r.width / 2
    : Math.max(r.left + 12, Math.min(cx, r.right - 12));
  const py = dedans
    ? r.top + r.height / 2
    : Math.max(r.top, Math.min(cy, r.bottom));
  const angle = (Math.atan2(py - cy, px - cx) * 180) / Math.PI;

  return dessous
    ? { cible: r, dessous, left, top: r.bottom + ECART, angle }
    : { cible: r, dessous, left, bottom, angle };
}

export default function Tutoriel({
  etapes,
  onFin,
  onTermine = onFin,
  finLabel = 'C’est parti',
}: {
  etapes: Etape[];
  onFin: () => void;
  onTermine?: () => void;
  finLabel?: string;
}) {
  const [i, setI] = useState(0);
  // Incrémenté pour se replacer : défilement, redimensionnement, nouvelle étape
  const [, setRepere] = useState(0);
  const suivant = useRef<HTMLButtonElement>(null);
  const etape = etapes[i];
  const derniere = i === etapes.length - 1;

  // La position se lit dans la page à chaque rendu. Au tout premier rendu,
  // l'élément n'est pas encore affiché : la bulle attend l'image suivante.
  const el = etape?.cible ? document.querySelector(etape.cible) : null;
  const place = visible(el) ? placer(el) : null;

  // À chaque étape : amener l'élément au milieu de l'écran, puis se replacer
  useLayoutEffect(() => {
    const cible = etape?.cible ? document.querySelector(etape.cible) : null;
    if (visible(cible)) {
      const reduit = window.matchMedia('(prefers-reduced-motion: reduce)');
      cible.scrollIntoView({
        block: 'center',
        behavior: reduit.matches ? 'auto' : 'smooth',
      });
    }
    suivant.current?.focus({ preventScroll: true });
    const frame = requestAnimationFrame(() => setRepere((n) => n + 1));
    return () => cancelAnimationFrame(frame);
  }, [etape]);

  // Suivre le défilement et le redimensionnement
  useEffect(() => {
    let frame = 0;
    const onMove = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setRepere((n) => n + 1));
    };
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, []);

  const avancer = useCallback(() => {
    if (derniere) onTermine();
    else setI((n) => n + 1);
  }, [derniere, onTermine]);

  // Clavier : Échap pour quitter, flèches pour avancer ou revenir
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFin();
      else if (e.key === 'ArrowRight') avancer();
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [avancer, onFin]);

  if (!etape) return null;

  return createPortal(
    <div className="tuto">
      {/* Empêche de cliquer ailleurs pendant la visite */}
      <div className="tuto__voile" onClick={(e) => e.stopPropagation()} />
      {place ? (
        <div
          className="tuto__halo"
          style={{
            left: place.cible.left - 6,
            top: place.cible.top - 6,
            width: place.cible.width + 12,
            height: place.cible.height + 12,
          }}
        />
      ) : (
        <div className="tuto__fond" />
      )}
      {/* Sans élément à pointer, la goutte parle depuis le bas de l'écran */}
      <div
        className={`tuto__guide${
          place ? (place.dessous ? '' : ' is-dessus') : ' is-centre'
        }`}
        style={
          place
            ? { left: place.left, top: place.top, bottom: place.bottom }
            : undefined
        }
        role="dialog"
        aria-modal="true"
        aria-labelledby="tuto-titre"
        aria-describedby="tuto-texte"
      >
        <Mascotte size={MASCOTTE} angle={place?.angle} />
        <div className="tuto__bulle" key={i}>
          <p className="tuto__titre" id="tuto-titre">
            {etape.titre}
          </p>
          <p className="tuto__texte" id="tuto-texte">
            {etape.texte}
          </p>
          <div className="tuto__actions">
            <span className="tuto__pas" aria-live="polite">
              {i + 1} sur {etapes.length}
            </span>
            <span className="tuto__boutons">
              {i > 0 ? (
                <button className="btn" onClick={() => setI((n) => n - 1)}>
                  Retour
                </button>
              ) : (
                <button className="btn" onClick={onFin}>
                  Plus tard
                </button>
              )}
              <button
                ref={suivant}
                className="btn btn--primary"
                onClick={avancer}
              >
                {derniere ? finLabel : (etape.suivant ?? 'Suivant')}
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
