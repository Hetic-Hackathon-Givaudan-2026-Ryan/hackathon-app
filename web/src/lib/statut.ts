import type { Prospect } from '../types';

// Statut d'un prospect pour Givaudan, tiré de son historique (champ `history`).
// Trois cas sur la maquette v3 : jamais approché, déjà contacté, déjà client.
export type Statut = 'nouveau' | 'contacte' | 'client';

export function statut(p: Prospect): Statut {
  const h = p.history.toLowerCase();
  if (/^client/.test(h)) return 'client';
  if (!h || h.startsWith('aucun')) return 'nouveau';
  return 'contacte';
}

export const STATUT_LABEL: Record<Statut, string> = {
  nouveau: 'Nouveau prospect',
  contacte: 'Déjà contacté',
  client: 'Client Givaudan',
};
