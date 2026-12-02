import type { Prospect, Signal } from '../types';
import { statut } from './statut';

// Préparation au rendez-vous (maquette v3, onglet « Préparation au RDV ») :
// les zones d'ombre à clarifier, puis les questions à poser, chacune avec ce
// sur quoi elle s'appuie (un signal, une zone d'ombre ou les interlocuteurs).

export interface ZoneOmbre {
  sujet: string;
  texte: string;
  detail?: string; // ce que l'équipe Data a cherché sans le trouver
}

// Ce que ni le CRM ni les sources ne disent. Avec le jeu de l'équipe Data,
// ce sont les faits qu'elle a cherchés sans les trouver (p.blindSpots) ; à
// défaut, des repères tirés de la fiche (segment, interlocuteurs, historique).
// Le processus d'achat n'est jamais dans les sources : il est toujours là.
export function zonesOmbre(p: Prospect): ZoneOmbre[] {
  const [achat, fournisseur, budget] = reperes(p);
  if (!p.blindSpots?.length) return [achat, fournisseur, budget];
  const data = p.blindSpots.map((z) => ({ ...z }));
  return [
    achat,
    ...data,
    // Le budget arôme n'est jamais publié : repère ajouté s'il manque
    ...(data.some((z) => /budget/i.test(z.sujet)) ? [] : [budget]),
  ];
}

function reperes(p: Prospect): [ZoneOmbre, ZoneOmbre, ZoneOmbre] {
  const gout = p.segment === 'Taste & Wellbeing';
  const fournisseur = gout ? 'un aromaticien' : 'une maison de parfums';
  const poste = gout ? 'arômes' : 'parfum';

  // Les services représentés parmi les interlocuteurs : « innovation, achats
  // et marketing »
  const services = [
    ...new Set(
      p.contacts
        .map((c) => c.role.toLowerCase())
        .map((r) =>
          /achat|acheteu/.test(r)
            ? 'achats'
            : /marketing|brand|category/.test(r)
              ? 'marketing'
              : /innovation/.test(r)
                ? 'innovation'
                : /r&d|formulation|olfactif|qualité/.test(r)
                  ? 'R&D'
                  : /général|gérant|fondat|cofondat|direct/.test(r)
                    ? 'direction'
                    : '',
        )
        .filter(Boolean),
    ),
  ];
  const qui =
    services.length > 1
      ? `qui valide entre ${services.slice(0, -1).join(', ')} et ${services.at(-1)}, et en combien de temps ?`
      : 'qui décide, et en combien de temps ?';

  return [
    { sujet: 'Processus d’achat', texte: qui },
    statut(p) === 'client'
      ? {
          sujet: 'Fournisseurs actuels',
          texte: 'quelles gammes confient-ils encore à d’autres fournisseurs ?',
        }
      : {
          sujet: 'Fournisseur actuel',
          texte: `travaillent-ils déjà avec ${fournisseur} sur cette gamme ?`,
        },
    {
      sujet: `Budget ${poste}`,
      texte: gout
        ? 'quelle enveloppe au kilo ? L’arôme est souvent le poste le plus cher de la recette.'
        : 'quelle enveloppe pour le parfum de la gamme ? Il pèse lourd dans le coût de la formule.',
    },
  ];
}

// Ce sur quoi s'appuie une question, affiché en étiquette « Basée sur »
export type Base =
  | { type: 'signal'; signal: Signal }
  | { type: 'zone'; zone: ZoneOmbre }
  | { type: 'contacts' }
  | { type: 'point'; n: number }; // point « À retenir » sans signal retrouvé

export interface QuestionPrep {
  text: string;
  bases: Base[];
}

// Les points « À retenir » citent leur source (« LinkedIn · 6 nov. 2026 ») :
// on retrouve le signal d'où ils viennent pour l'afficher sous la question.
function signalDuPoint(p: Prospect, n: number): Signal | undefined {
  const source = p.takeaways[n - 1]?.source.toLowerCase() ?? '';
  return p.signals.find((s) => source.startsWith(s.source.toLowerCase()));
}

export function questionsPrep(p: Prospect): QuestionPrep[] {
  const redigees: QuestionPrep[] = p.questions.map((q) => {
    if (q.links === 'contacts')
      return { text: q.text, bases: [{ type: 'contacts' }] };
    const bases: Base[] = [];
    for (const n of q.links) {
      const signal = signalDuPoint(p, n);
      const base: Base = signal
        ? { type: 'signal', signal }
        : { type: 'point', n };
      const deja = bases.some(
        (b) =>
          (b.type === 'signal' && signal && b.signal === signal) ||
          (b.type === 'point' && !signal && b.n === n),
      );
      if (!deja) bases.push(base);
    }
    return { text: q.text, bases };
  });

  // Une question par zone d'ombre, à la suite de celles de l'analyse
  const gout = p.segment === 'Taste & Wellbeing';
  const toutes = zonesOmbre(p);
  const trouve = (re: RegExp) => toutes.find((z) => re.test(z.sujet));
  const achat = trouve(/achat/i);
  const fournisseur = trouve(/fournisseur/i);
  const budget = trouve(/budget/i);
  const client = statut(p) === 'client';
  // Une zone d'ombre déjà abordée par une question de l'analyse n'en ajoute
  // pas une seconde (ex. « Avec quels fournisseurs d'arômes travaillez-vous ? »)
  const deja = (re: RegExp) => redigees.some((q) => re.test(q.text));
  // Une zone absente (ex. fournisseur déjà connu) n'ajoute pas de question
  const ajouts: (QuestionPrep | undefined)[] = [
    achat && {
      text: `Qui valide le choix des ${gout ? 'arômes' : 'parfums'}, et selon quels critères ?`,
      bases: [{ type: 'zone', zone: achat }],
    },
    fournisseur && {
      text: client
        ? 'Quelles gammes confiez-vous encore à d’autres fournisseurs, et pourquoi ?'
        : `Travaillez-vous déjà avec ${gout ? 'un aromaticien' : 'une maison de parfums'} sur cette gamme ?`,
      bases: [{ type: 'zone', zone: fournisseur }],
    },
    budget && {
      text: `Quel budget prévoyez-vous pour ${gout ? 'les arômes' : 'le parfum'} de ce projet ?`,
      bases: [{ type: 'zone', zone: budget }],
    },
  ];
  const sujets = [
    /valid|décid|dernier mot/i,
    /fournisseur|aromaticien|maison de parfums/i,
    /budget|enveloppe/i,
  ];
  // Une question de l'analyse sans lien, mais sur le thème d'une zone
  // d'ombre, s'appuie sur cette zone
  const zones = [achat, fournisseur, budget];
  for (const q of redigees)
    if (!q.bases.length) {
      const i = sujets.findIndex((re) => re.test(q.text));
      const zone = zones[i];
      if (zone) q.bases.push({ type: 'zone', zone });
    }
  return [
    ...redigees,
    ...ajouts.filter(
      (q, i): q is QuestionPrep => q !== undefined && !deja(sujets[i]),
    ),
  ];
}
