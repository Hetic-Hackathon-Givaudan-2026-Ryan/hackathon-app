// Contrat des données affichées par le front (wireframe v2).
// Rempli par l'API (GET /api/prospects, openapi.yaml) ou, en mode mock, par mock.ts.

export type Segment = 'Taste & Wellbeing' | 'Fragrance & Beauty';
export type Size = 'TPE' | 'PME' | 'ETI' | 'GE';
export type Reach = 'Locale' | 'Régionale' | 'Nationale' | 'Internationale';

export type SignalKind =
  | 'Lancement produit'
  | 'Offre d’emploi'
  | 'Réglementation'
  | 'Expansion'
  | 'Levée de fonds'
  | 'Changement de direction';

export interface Signal {
  kind: SignalKind;
  summary: string; // une phrase, affichée sur les cartes
  source: string;
  url?: string; // lien vers la source, s'il est connu
  date: string; // ISO
}

// Un point de la synthèse « À retenir ». `text` accepte **gras**.
export interface Takeaway {
  text: string;
  source: string;
}

export interface Question {
  text: string;
  // Numéros des points « À retenir » liés (à partir de 1), ou les interlocuteurs
  links: number[] | 'contacts';
}

export interface Contact {
  name: string;
  role: string;
  since?: string;
  buyingRole: string; // rôle dans l'achat
  why?: string;
  email: string;
  phone?: string; // fictif (plage +33 1 99 00) ou standard de l’entreprise
  recommended?: boolean;
}

export interface ScoreItem {
  label: string;
  value: number;
  max: number;
}

export interface ScoreAxis {
  label: string; // ex. « Potentiel » (jeu fictif) ou « Timing, avant le brief »
  value: number;
  max: number;
  items: ScoreItem[];
  notes?: string[]; // détail des points, affiché sous les barres
}

export interface ScoreDetail {
  total: number; // 0-100
  trend?: number; // évolution récente, en points (+ ça monte, - ça baisse)
  rank: number; // rang dans le portefeuille
  reliability: 'élevée' | 'moyenne' | 'faible';
  sources: number;
  axes: ScoreAxis[]; // 3 critères (jeu fictif) ou 5 (équipe data)
}

// Qui a rédigé la fiche « À retenir » / « Questions à poser », et quand
export interface FicheInfo {
  model: string;
  origin: 'seed' | 'regeneration'; // pré-rédigée en base, ou régénérée à la demande
  source?: 'cache' | 'direct'; // donné par l'API : cache = pré-rédigée
  createdAt: string; // ISO
}

export interface Prospect {
  id: string;
  name: string;
  segment: Segment;
  activity: string;
  country: string;
  city: string;
  size: Size;
  revenue?: string; // CA estimé, déjà mis en forme
  reach: Reach;
  website: string;
  why: string; // « Pourquoi maintenant »
  score: ScoreDetail;
  signals: Signal[]; // le plus marquant en premier
  takeaways: Takeaway[];
  questions: Question[];
  contacts: Contact[];
  history: string;
  // Jeu de l'équipe Data (absents pour le jeu fictif)
  brands?: string; // marques connues, si le nom légal ne les dit pas
  projectType?: string; // « Sur-mesure (R&D) », « Intermédiaire », « Catalogue »
  budgetAlert?: boolean; // budget arôme à valider
  headcount?: string; // tranche d'effectif
  officialUrl?: string; // fiche officielle (annuaire des entreprises)
  blindSpots?: { sujet: string; texte: string; detail?: string }[];
  fiche?: FicheInfo; // absent tant que la fiche n'a pas été rédigée
}

export interface SalesUser {
  firstName: string;
  lastName: string;
  role?: string; // ex. KAM · Europe
}

export interface Briefing {
  user: SalesUser;
  signals: { prospect: Prospect; signal: Signal }[];
  priorities: Prospect[];
  followed: number; // prospects suivis dans le portefeuille
  toPrioritise: number; // dont ceux à prioriser (score au palier « chaud »)
}
