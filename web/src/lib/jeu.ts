import type { Prospect } from '../types';
import { getProspects } from '../data/api';
import { useData } from './useData';

// Quel jeu de données est chargé : le jeu fictif du dépôt (sites en
// « .example », db/demo/prospects.json) ou celui de l'équipe data (vraies
// entreprises, sources publiques). Les bandeaux et la page « À propos » en
// dépendent, pour ne jamais dire « fictif » sur des données réelles ni
// l'inverse.
export type Jeu = 'fictif' | 'reel';

export const jeuDe = (prospects: Prospect[]): Jeu =>
  prospects.length > 0 && prospects.every((p) => p.website.endsWith('.example'))
    ? 'fictif'
    : 'reel';

// undefined tant que la liste n'est pas chargée
export function useJeu(): Jeu | undefined {
  const { data } = useData('prospects', getProspects);
  return data ? jeuDe(data) : undefined;
}
