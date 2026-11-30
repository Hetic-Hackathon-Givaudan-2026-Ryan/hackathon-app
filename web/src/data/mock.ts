// Données fictives pour la démo : entreprises, personnes et sources sont inventées.
// demo.json est généré par db/demo/generer.py, avec le même contenu que
// db/init/004-prospects-seed.sql : modifier db/demo/prospects.json puis relancer
// le script, jamais demo.json à la main.
import type { Prospect } from '../types';
import demo from './demo.json';

export const currentUser = {
  firstName: 'Anne Marie',
  lastName: 'Lefèvre',
  role: 'KAM · Europe',
};

// Les chaînes du JSON sont typées `string` : le script garantit les valeurs
// attendues par types.ts (segments, tailles, types de signaux…).
export const prospects = demo as unknown as Prospect[];
