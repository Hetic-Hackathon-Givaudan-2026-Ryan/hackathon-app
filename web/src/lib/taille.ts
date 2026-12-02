// Libellé d'une taille d'entreprise, pour l'affichage
export const tailleLabel = (s: string) =>
  ({ GE: 'Grand groupe', ETI: 'ETI', PME: 'PME', TPE: 'TPE' })[s] ?? s;

// Interlocuteur dont on connaît le rôle mais pas encore le nom (jeu de
// l'équipe data : « Nom à identifier ») : on affiche alors son rôle
export const nomInconnu = (name: string) =>
  !name.trim() || /^nom à identifier$/i.test(name.trim());
export const nomContact = (c: { name: string; role: string }) =>
  nomInconnu(c.name) ? c.role : c.name;
