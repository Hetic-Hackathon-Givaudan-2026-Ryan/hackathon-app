import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { Prospect } from '../types';
import { getProspects } from '../data/api';
import { plural } from '../lib/format';
import { SEUILS } from '../lib/score';
import { statut, STATUT_LABEL, type Statut } from '../lib/statut';
import { useData } from '../lib/useData';
import DatasetBar from '../components/DatasetBar';
import FilterMenu from '../components/FilterMenu';
import ProspectTable, { columns } from '../components/ProspectTable';
import { LoadError, Loading, ScoreLegend } from '../components/ui';

const sorts = {
  score: {
    label: 'Score',
    fn: (a: Prospect, b: Prospect) => b.score.total - a.score.total,
  },
  nom: {
    label: 'Nom',
    fn: (a: Prospect, b: Prospect) => a.name.localeCompare(b.name, 'fr'),
  },
  signal: {
    label: 'Dernier signal',
    fn: (a: Prospect, b: Prospect) =>
      (b.signals[0]?.date ?? '').localeCompare(a.signals[0]?.date ?? ''),
  },
};
type SortKey = keyof typeof sorts;

// Les filtres vivent dans l'adresse : on peut partager ou recharger une vue.
// Toute la liste s'affiche d'un bloc, en défilant (pas de pagination).
export default function Prospects() {
  const { data: prospects, error } = useData('prospects', getProspects);
  const [params, setParams] = useSearchParams();

  const q = params.get('q') ?? '';
  const segments = params.getAll('segment');
  const countries = params.getAll('pays');
  const minScore = Number(params.get('score') ?? 0);
  const sizes = params.getAll('taille');
  const statuts = params.getAll('statut');
  const sortParam = params.get('tri');
  const sort: SortKey =
    sortParam && sortParam in sorts ? (sortParam as SortKey) : 'score';

  const update = (changes: Record<string, string | string[] | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      next.delete(k);
      for (const x of v === null ? [] : Array.isArray(v) ? v : [v])
        if (x) next.append(k, x);
    }
    setParams(next, { replace: true });
  };

  const all = useMemo(() => prospects ?? [], [prospects]);
  const options = useMemo(
    () => ({
      segments: [...new Set(all.map((p) => p.segment))].sort(),
      sizes: [...new Set(all.map((p) => p.size))].sort(),
      countries: [...new Set(all.map((p) => p.country))].sort((a, b) =>
        a.localeCompare(b, 'fr'),
      ),
    }),
    [all],
  );

  // Filtrer une liste de cette taille à chaque rendu ne coûte rien
  const key = params.toString();
  const query = q.trim().toLowerCase();
  const rows = all
    .filter(
      (p) =>
        !query ||
        `${p.name} ${p.brands ?? ''} ${p.segment} ${p.activity} ${p.country} ${p.city}`
          .toLowerCase()
          .includes(query),
    )
    .filter((p) => !segments.length || segments.includes(p.segment))
    .filter((p) => !countries.length || countries.includes(p.country))
    .filter((p) => p.score.total >= minScore)
    .filter((p) => !sizes.length || sizes.includes(p.size))
    .filter((p) => !statuts.length || statuts.includes(statut(p)))
    .sort(sorts[sort].fn);

  if (error)
    return (
      <main className="page">
        <DatasetBar />
        <LoadError error={error} />
      </main>
    );
  if (!prospects)
    return (
      <main className="page">
        <Loading />
      </main>
    );

  const filtered =
    q ||
    segments.length ||
    countries.length ||
    minScore ||
    sizes.length ||
    statuts.length;
  const clear = () => setParams({}, { replace: true });

  return (
    <main className="page liste">
      <DatasetBar />
      <header className="liste__head">
        <div>
          <h1>Prospects</h1>
          <p className="lede">
            {plural(all.length, 'entreprise')} dans votre territoire · Europe
          </p>
        </div>
        <label className="search liste__search" role="search">
          <span className="sr">Rechercher une entreprise ou une activité</span>
          <input
            type="search"
            placeholder="Rechercher une entreprise ou une activité"
            value={q}
            onChange={(e) => update({ q: e.target.value })}
          />
        </label>
      </header>

      <div className="toolbar">
        <div className="toolbar__filters">
          <FilterMenu
            label="Segment"
            summary={
              segments.length === 1
                ? segments[0]
                : `Segment · ${segments.length}`
            }
            multiple
            options={options.segments.map((s) => ({ value: s, label: s }))}
            selected={segments}
            onChange={(v) => update({ segment: v })}
          />
          <FilterMenu
            label="Pays"
            summary={
              countries.length === 1
                ? countries[0]
                : `Pays · ${countries.length}`
            }
            multiple
            options={options.countries.map((c) => ({ value: c, label: c }))}
            selected={countries}
            onChange={(v) => update({ pays: v })}
          />
          <FilterMenu
            label="Taille"
            summary={sizes.length === 1 ? sizes[0] : `Taille · ${sizes.length}`}
            multiple
            options={options.sizes.map((t) => ({ value: t, label: t }))}
            selected={sizes}
            onChange={(v) => update({ taille: v })}
          />
          <FilterMenu
            label="Statut"
            summary={
              statuts.length === 1
                ? STATUT_LABEL[statuts[0] as Statut]
                : `Statut · ${statuts.length}`
            }
            multiple
            options={(Object.keys(STATUT_LABEL) as Statut[]).map((k) => ({
              value: k,
              label: STATUT_LABEL[k],
            }))}
            selected={statuts}
            onChange={(v) => update({ statut: v })}
          />
          {minScore ? (
            <FilterMenu
              label="Score"
              summary={`Score ≥ ${minScore}`}
              options={[SEUILS.tiede, SEUILS.chaud].map((n) => ({
                value: String(n),
                label: `${n} et plus`,
              }))}
              selected={minScore ? [String(minScore)] : []}
              onChange={(v) => update({ score: v })}
            />
          ) : null}
          {filtered ? (
            <button type="button" className="link reset" onClick={clear}>
              Effacer
            </button>
          ) : null}
        </div>
        <div className="toolbar__sort">
          <span className="muted">Trier par</span>
          <FilterMenu
            variant="text"
            align="end"
            label={`${sorts[sort].label} ↓`}
            options={(Object.keys(sorts) as SortKey[]).map((k) => ({
              value: k,
              label: sorts[k].label,
            }))}
            selected={[sort]}
            onChange={(v) =>
              update({ tri: v[0] && v[0] !== 'score' ? v[0] : null })
            }
          />
        </div>
      </div>

      <p className="sr" aria-live="polite">
        {plural(rows.length, 'résultat')}
      </p>

      <div className="board">
        <ProspectTable
          caption="Base des prospects"
          animateKey={key}
          rows={rows}
          empty={
            <>
              Aucun prospect ne correspond à ces critères.{' '}
              <button type="button" className="link" onClick={clear}>
                Effacer les filtres
              </button>
            </>
          }
          cols={[
            columns.name,
            columns.activity,
            columns.zone,
            columns.size,
            columns.signal,
            columns.contact,
            columns.history,
            columns.score,
          ]}
        />

        {rows.length > 0 && (
          <p className="pager">{plural(rows.length, 'prospect')} affichés</p>
        )}
      </div>
      <ScoreLegend />
    </main>
  );
}
