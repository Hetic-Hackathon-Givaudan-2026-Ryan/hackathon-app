/* global process, console, URL */
// Complète les tables du site avec le travail de l'équipe Data.
//
// L'équipe Data tient ses données dans le schéma `data_givaudan` de la branche
// Neon « data » (un onglet de son Excel par table). Ce script les lit et écrit
// un fichier SQL, rejouable sur toute base qui contient déjà ses 15 prospects
// (export neon_v2.sql) : branche « data », VPS, base locale.
//
// Il ajoute, sans rien supprimer :
// - le lien de chaque source d'actualité (signals.url) ;
// - le nom légal de la société, et ses marques connues s'il ne les dit pas ;
// - le type de projet, l'alerte budget, la tranche d'effectif, la fiche officielle ;
// - les zones d'ombre : les faits cherchés sans être trouvés.
//
// Usage (depuis la racine, dans le Dev Container) :
//   SOURCE_URL=<URL de la branche data> node db/equipe-data/enrichir.mjs > enrichir.sql
//   psql "<URL de la base cible>" -v ON_ERROR_STOP=1 -f enrichir.sql
// SOURCE_URL est dans .env.data.local (DATA_BRANCHE_URL), jamais dans le dépôt.

import { createRequire } from 'node:module';

const require = createRequire(
  new URL('../../api/package.json', import.meta.url),
);
// PG_MODULE : autre module compatible pg (ex. pilote WebSocket de Neon quand le
// port 5432 est bloqué) ; par défaut, le pg de l'API
const { Pool } = process.env.PG_MODULE
  ? await import(process.env.PG_MODULE)
  : require('pg');

if (!process.env.SOURCE_URL) {
  console.error('SOURCE_URL manquante : URL de la branche Neon « data »');
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.SOURCE_URL });
const q = async (sql) => (await pool.query(sql)).rows;

// Littéral SQL (chaîne), NULL si vide
const lit = (v) =>
  v === null || v === undefined || String(v).trim() === ''
    ? 'NULL'
    : `'${String(v).trim().replaceAll("'", "''")}'`;

// « Non trouvé (fabrication sous-traitée…) » : manquant, avec un détail
const MANQUE = /^(non trouvé|inconnu|comptes non publiés)/i;
const detailDe = (v) => String(v).match(/\((.+)\)\s*$/)?.[1];

// Colonne de la vue de l'équipe Data → zone d'ombre et question à poser
const ZONES = [
  [
    'fournisseur_d_aromes_connu',
    'Fournisseur actuel',
    'travaillent-ils déjà avec un aromaticien sur cette gamme ?',
  ],
  ['croissance', 'Croissance', 'comment évoluent leurs ventes cette année ?'],
  [
    'positionnement_prix',
    'Positionnement prix',
    'à quel prix leurs produits se vendent-ils ?',
  ],
  [
    'sante_financiere',
    'Budget',
    'quelle enveloppe pour les arômes ? Leurs comptes ne sont pas publiés.',
  ],
  [
    'reglementation_qui_les_touche',
    'Réglementation',
    'une contrainte (Nutri-Score, sucre, allergènes) pèse-t-elle sur leurs recettes ?',
  ],
  ['r_d_interne', 'R&D', 'peuvent-ils tester des échantillons en interne ?'],
];

// Marques : l'ancien nom affiché, s'il n'est pas déjà dans le nom légal
// (« LU (Mondelez France) » → « LU » à côté de « Mondelez France Biscuits Production »)
const mots = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((m) => m.length > 1);
function marques(ancien, legal) {
  if (!ancien) return null;
  const court = ancien.replace(/\s*\(.*\)\s*$/, '').trim();
  const dans = new Set(mots(legal));
  return mots(court).every((m) => dans.has(m)) ? null : court;
}

try {
  const prospects = await q(`
    SELECT d.siren, d.entreprise, d.effectif, d.type_de_projet, d.alerte_budget,
           d.fiche_officielle, p.name AS ancien_nom, row_to_json(v) AS vue
    FROM data_givaudan.prospects d
    LEFT JOIN data_givaudan.vue v ON v.siren = d.siren
    LEFT JOIN public.prospects p ON p.id = d.siren
    ORDER BY d.siren`);
  const actualites = await q(`
    SELECT siren, n::int AS n, lien FROM data_givaudan.actualites
    WHERE lien LIKE 'http%' ORDER BY siren, n::int`);

  const out = [];
  out.push(
    `-- Généré par db/equipe-data/enrichir.mjs le ${new Date().toISOString()}`,
  );
  out.push('-- Source : schéma data_givaudan de la branche Neon « data »');
  out.push('BEGIN;');
  // Colonnes ajoutées après le premier démarrage (db/init ne rejoue pas)
  out.push(`ALTER TABLE prospects
  ADD COLUMN IF NOT EXISTS brands TEXT,
  ADD COLUMN IF NOT EXISTS project_type TEXT,
  ADD COLUMN IF NOT EXISTS budget_alert BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS headcount TEXT,
  ADD COLUMN IF NOT EXISTS official_url TEXT,
  ADD COLUMN IF NOT EXISTS blind_spots JSONB;`);
  out.push('ALTER TABLE signals ADD COLUMN IF NOT EXISTS url TEXT;');

  for (const p of prospects) {
    const vue = p.vue ?? {};
    const zones = ZONES.filter(
      ([col]) => vue[col] && MANQUE.test(vue[col]),
    ).map(([col, sujet, texte]) => {
      const detail = detailDe(vue[col]);
      return detail ? { sujet, texte, detail } : { sujet, texte };
    });
    if (
      /^oui/i.test(p.alerte_budget ?? '') &&
      !zones.some((z) => z.sujet === 'Budget')
    )
      zones.push({
        sujet: 'Budget',
        texte: 'à valider avant de proposer un projet sur-mesure.',
      });
    const brands = marques(p.ancien_nom, p.entreprise);
    out.push(`UPDATE prospects SET
  name = ${lit(p.entreprise)},
  brands = ${brands ? lit(brands) : 'brands'},
  project_type = ${lit(p.type_de_projet)},
  budget_alert = ${/^oui/i.test(p.alerte_budget ?? '') ? 'true' : 'false'},
  headcount = ${lit(p.effectif)},
  official_url = ${lit(p.fiche_officielle)},
  blind_spots = ${lit(JSON.stringify(zones))}::jsonb
WHERE id = ${lit(p.siren)};`);
  }
  for (const a of actualites)
    out.push(
      `UPDATE signals SET url = ${lit(a.lien)} WHERE prospect_id = ${lit(a.siren)} AND position = ${a.n};`,
    );
  out.push('COMMIT;');
  process.stdout.write(`${out.join('\n')}\n`);
  console.error(
    `${prospects.length} prospects, ${actualites.length} liens d'actualités`,
  );
} catch (e) {
  console.error('ÉCHEC :', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
