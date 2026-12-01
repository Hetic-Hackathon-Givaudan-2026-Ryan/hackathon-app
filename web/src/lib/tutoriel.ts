// La mascotte qui fait visiter : une goutte d'essence. Son nom est celui de
// l'essence de fleur d'oranger.
export const MASCOTTE = 'Néroli';

// Visites guidées déjà vues, gardées dans le navigateur. Si le stockage est
// bloqué (navigation privée stricte), la visite se rouvre, sans gêner.
export const TUTO = {
  accueil: 'copilote.tutoriel',
  fiche: 'copilote.tutoriel.fiche',
} as const;

type Cle = (typeof TUTO)[keyof typeof TUTO];

export function dejaVu(cle: Cle): boolean {
  try {
    return localStorage.getItem(cle) === 'vu';
  } catch {
    return false;
  }
}

export function marquerVu(cle: Cle): void {
  try {
    localStorage.setItem(cle, 'vu');
  } catch {
    // stockage bloqué : la visite se rouvrira à la prochaine visite
  }
}
