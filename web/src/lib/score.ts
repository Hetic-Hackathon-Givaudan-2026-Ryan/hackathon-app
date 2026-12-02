// Palier d'un prospect, tiré de son score sur 100 (maquette v3) : à prioriser
// à 75 et plus, à suivre de 60 à 74, en veille en dessous. Les mêmes seuils
// servent à la pastille du score, à la légende et au compteur de l'accueil.
export type Temperature = 'chaud' | 'tiede' | 'froid';

export const SEUILS = { chaud: 75, tiede: 60 } as const;

export function temperature(total: number): Temperature {
  return total >= SEUILS.chaud
    ? 'chaud'
    : total >= SEUILS.tiede
      ? 'tiede'
      : 'froid';
}

export const TEMPERATURE_LABEL: Record<Temperature, string> = {
  chaud: 'À prioriser',
  tiede: 'À suivre',
  froid: 'En veille',
};
