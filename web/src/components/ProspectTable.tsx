import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Prospect } from '../types';
import { daysAgo } from '../data/api';
import { historiqueCourt, statut, STATUT_LABEL } from '../lib/statut';
import { nomInconnu, tailleLabel } from '../lib/taille';
import { CompanyMark, ScorePill } from './ui';

// Deux lignes dans une cellule : le principal, puis un détail en gris
const Deux = ({ a, b }: { a: ReactNode; b?: ReactNode }) => (
  <span className="cell2">
    {a}
    {b && <small>{b}</small>}
  </span>
);

const ilYa = (iso: string) => {
  const n = daysAgo(iso);
  return n <= 0 ? 'aujourd’hui' : `il y a ${n} j`;
};

// Interlocuteur conseillé, sinon le premier connu
const cle = (p: Prospect) =>
  p.contacts.find((c) => c.recommended) ?? p.contacts[0];

export interface Column {
  key: string;
  label: ReactNode;
  cell: (p: Prospect) => ReactNode;
  className?: string;
}

// Colonnes de la liste des prospects (maquette v3)
export const columns = {
  name: {
    key: 'name',
    label: 'Entreprise',
    className: 'col-name',
    cell: (p) => {
      const s = statut(p);
      return (
        <span className="company">
          <CompanyMark name={p.name} />
          <span>
            <Link to={`/prospects/${p.id}`}>{p.name}</Link>
            {p.brands && <small className="marques">{p.brands}</small>}
            <span className={`statut statut--${s}`}>{STATUT_LABEL[s]}</span>
          </span>
        </span>
      );
    },
  },
  activity: {
    key: 'activity',
    label: 'Activité',
    className: 'col-activity',
    cell: (p) => <Deux a={p.activity} b={p.segment} />,
  },
  zone: {
    key: 'zone',
    label: 'Zone',
    cell: (p) => <Deux a={p.country} b={p.city} />,
  },
  size: {
    key: 'size',
    label: 'Taille · CA',
    cell: (p) => <Deux a={tailleLabel(p.size)} b={p.revenue} />,
  },
  signal: {
    key: 'signal',
    label: 'Dernier signal',
    cell: (p) => {
      const s = p.signals[0];
      return s ? (
        <Deux a={s.kind} b={ilYa(s.date)} />
      ) : (
        <Deux a="Aucun signal récent" b="—" />
      );
    },
  },
  contact: {
    key: 'contact',
    label: 'Interlocuteur clé',
    cell: (p) => {
      const c = cle(p);
      if (!c) return <Deux a="Non identifié" b="—" />;
      return nomInconnu(c.name) ? (
        <Deux a={c.role} b="Nom à identifier" />
      ) : (
        <Deux a={c.name} b={c.role} />
      );
    },
  },
  history: {
    key: 'history',
    label: 'Historique Givaudan',
    className: 'col-history',
    cell: (p) => <span title={p.history}>{historiqueCourt(p)}</span>,
  },
  score: {
    key: 'score',
    label: 'Score',
    className: 'col-score',
    cell: (p) => <ScorePill score={p.score} />,
  },
} satisfies Record<string, Column>;

// Tableau de prospects : toute la ligne ouvre la fiche, le nom reste le lien
// pour le clavier et les lecteurs d'écran.
export default function ProspectTable({
  rows,
  cols,
  caption,
  empty,
  animateKey,
}: {
  rows: Prospect[];
  cols: Column[];
  caption: string;
  empty?: ReactNode;
  animateKey?: string; // change quand les filtres changent, pour un fondu court
}) {
  const navigate = useNavigate();

  return (
    <div className="table-wrap">
      <table className="table table--rows">
        <caption className="sr">{caption}</caption>
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c.key} scope="col" className={c.className}>
                {c.label}
              </th>
            ))}
            <th aria-hidden="true" className="col-go"></th>
          </tr>
        </thead>
        <tbody key={animateKey} className="fade-in">
          {rows.length === 0 ? (
            <tr className="empty">
              <td colSpan={cols.length + 1}>{empty}</td>
            </tr>
          ) : (
            rows.map((p) => (
              <tr
                key={p.id}
                onClick={(e) => {
                  if (!(e.target as HTMLElement).closest('a, button'))
                    navigate(`/prospects/${p.id}`);
                }}
              >
                {cols.map((c) => (
                  <td
                    key={c.key}
                    className={c.className}
                    data-label={typeof c.label === 'string' ? c.label : ''}
                  >
                    {c.cell(p)}
                  </td>
                ))}
                <td className="col-go" aria-hidden="true">
                  <span className="chev">›</span>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
