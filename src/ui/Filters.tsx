import { useState } from 'react'
import { activeFilters, noFilters, type Filters } from '../domain/filters'
import { bins } from '../domain/elo'
import { titleOf, advance } from '../application/library'
import type { PageProps } from './shared'
export default function MatchFilters({ s, change, busy }: PageProps) {
  const [form, setForm] = useState(s.filters)
  const update = (f: Filters) => {
    setForm(f)
    void change((st) => advance({ ...st, filters: f }))
  }
  return (
    <details className="filter-box">
      <summary>Match filters · {activeFilters(s.filters)} active</summary>
      <div className="filter-grid">
        {(['originalMin', 'originalMax', 'currentMin', 'currentMax'] as const).map((k) => (
          <label key={k}>
            {k.replace('Min', ' minimum').replace('Max', ' maximum')} stars
            <select
              value={form[k] ?? ''}
              onChange={(e) =>
                setForm({ ...form, [k]: e.target.value ? Number(e.target.value) : null })
              }
            >
              <option value="">Any</option>
              {bins.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        ))}
        {(['yearMin', 'yearMax'] as const).map((k) => (
          <label key={k}>
            {k === 'yearMin' ? 'Earliest year' : 'Latest year'}
            <input
              type="number"
              value={form[k] ?? ''}
              onChange={(e) =>
                setForm({ ...form, [k]: e.target.value ? Number(e.target.value) : null })
              }
            />
          </label>
        ))}
        {(['genre', 'director', 'actor'] as const).map((k) => {
          const field = ({ genre: 'genres', director: 'directors', actor: 'cast' } as const)[k]
          const options = new Map(
            s.films.flatMap((f) =>
              (f.metadata?.[field] ?? []).map((c) => [String(c.id), c.name] as const),
            ),
          )
          return (
            <label key={k}>
              {k}
              <select value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })}>
                <option value="">Any</option>
                {[...options]
                  .sort((a, b) => a[1].localeCompare(b[1]))
                  .map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
              </select>
            </label>
          )
        })}
        <label>
          Film subset
          <select
            multiple
            aria-label="Film subset"
            value={form.subset}
            onChange={(e) =>
              setForm({ ...form, subset: Array.from(e.target.selectedOptions, (o) => o.value) })
            }
          >
            {s.films
              .filter((f) => f.elo !== null)
              .map((f) => (
                <option key={f.id} value={f.id}>
                  {titleOf(f)}
                </option>
              ))}
          </select>
        </label>
      </div>
      <small>
        Both films must match. Genre and people filters use cached metadata. An empty subset
        includes the full library.
      </small>
      <div className="toolbar">
        <button disabled={busy} onClick={() => update(form)}>
          Apply filters
        </button>
        <button disabled={busy} onClick={() => update(noFilters())}>
          Reset filters
        </button>
      </div>
    </details>
  )
}
