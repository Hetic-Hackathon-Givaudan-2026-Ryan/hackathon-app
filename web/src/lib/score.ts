// Palier d'un prospect, tiré de son score sur 100 : à prioriser
// à 65 et plus, à suivre de 55 à 64, en veille en dessous. Les mêmes seuils
// servent à la pastille du score, à la légende et au compteur de l'accueil.
// Seuils calés sur le barème de l'équipe data (5 critères) : les meilleurs
// prospects y plafonnent autour de 70, un 65 est donc déjà un très bon score.
export type Temperature = 'chaud' | 'tiede' | 'froid';

export const SEUILS = { chaud: 65, tiede: 55 } as const;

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
