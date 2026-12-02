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

// Historique avec Givaudan en quelques mots, pour la liste :
// « Aucun échange », « Client depuis 2021 », « Salon 2025, sans suite »…
export function historiqueCourt(p: Prospect): string {
  const h = p.history;
  const annee = h.match(/\b(19|20)\d{2}\b/)?.[0];
  const sansSuite = /sans suite/i.test(h) ? ', sans suite' : '';
  switch (statut(p)) {
    case 'nouveau':
      return 'Aucun échange';
    case 'client':
      return annee ? `Client depuis ${annee}` : 'Client Givaudan';
  }
  const quoi = /salon/i.test(h)
    ? 'Salon'
    : /échantillon/i.test(h)
      ? 'Échantillons'
      : 'Contact';
  return `${quoi}${annee ? ` ${annee}` : ''}${sansSuite}`;
}
