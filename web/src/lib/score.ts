// Température d'un prospect, tirée de son score sur 100. Les seuils suivent la
// liste « Prospects chauds » (score de 80 et plus) ; les couleurs sont les
// mêmes partout : pastille du score, légende, listes de la barre latérale.
export type Temperature = 'chaud' | 'tiede' | 'froid';

export const SEUILS = { chaud: 80, tiede: 60 } as const;

export function temperature(total: number): Temperature {
  return total >= SEUILS.chaud
    ? 'chaud'
    : total >= SEUILS.tiede
      ? 'tiede'
      : 'froid';
}

export const TEMPERATURE_LABEL: Record<Temperature, string> = {
  chaud: 'Chaud',
  tiede: 'Tiède',
  froid: 'Froid',
};
