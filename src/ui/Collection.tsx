import { useMemo, useState } from 'react'
import { Film as FilmIcon, Grid3X3, List } from 'lucide-react'
import { titleOf } from '../application/library'
import { posterFor } from '../application/posters'
import { stars } from '../domain/elo'
import { tracks } from '../domain/match'
import { dashboardMetrics, type Film, type Settings } from '../domain/types'
import { MetadataTools } from './Metadata'
import { signed, type PageProps } from './shared'

const pageSize = 48
export default function Collection({ s, change }: Pick<PageProps, 's' | 'change'>) {
  const [query, setQuery] = useState(''),
    [page, setPage] = useState(0)
  const films = useMemo(
    () =>
      s.films
        .filter((f) => !f.removed && titleOf(f).toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => titleOf(a).localeCompare(titleOf(b)) || (a.year ?? 0) - (b.year ?? 0)),
    [s.films, query],
  )
  const table = useMemo(() => tracks(s.votes), [s.votes])
  const start = Math.min(page, Math.max(0, Math.ceil(films.length / pageSize) - 1)) * pageSize
  const { dashboardView: view, dashboardMetric: metric } = s.settings
  function option(patch: Partial<Pick<Settings, 'dashboardView' | 'dashboardMetric'>>) {
    void change((st) => ({ ...st, settings: { ...st.settings, ...patch } }), true)
  }
  function stat(f: Film) {
    const count = table.get(f.id)?.count ?? 0
    if (metric === 'Comparisons') return count + (count === 1 ? ' comparison' : ' comparisons')
    if (f.elo === null) return 'Unrated'
    if (metric === 'Current rating') return stars(f.elo).toFixed(1) + ' ★'
    if (f.baseline === null) return 'New rating'
    const delta = stars(f.elo) - f.baseline
    return delta === 0 ? 'No change' : signed(delta) + ' ★'
  }
  return (
    <section className="collection">
      <div className="collection-header">
        <h2>Your films</h2>
        <div className="view-switch" role="group" aria-label="Collection view">
          {(['List', 'Grid'] as const).map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => option({ dashboardView: v })}>
              {v === 'List' ? <List size={15} /> : <Grid3X3 size={15} />} {v}
            </button>
          ))}
        </div>
      </div>
      <div className="catalogue-tools">
        <input
          type="search"
          aria-label="Search collection"
          placeholder="Find a film…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setPage(0)
          }}
        />
        <label>
          Show{' '}
          <select
            value={metric}
            onChange={(e) =>
              option({ dashboardMetric: e.target.value as Settings['dashboardMetric'] })
            }
          >
            {dashboardMetrics.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>
      <ul className={'catalogue ' + (view === 'Grid' ? 'poster-grid' : 'poster-list')}>
        {films.slice(start, start + pageSize).map((f) => (
          <li key={f.id}>
            <div className="catalogue-poster">
              <FilmIcon size={24} />
              {posterFor(f) && (
                <img
                  key={posterFor(f)}
                  src={posterFor(f)}
                  alt=""
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.hidden = true
                  }}
                />
              )}
            </div>
            <div className="caption">
              <strong>{titleOf(f)}</strong> <small>{f.year}</small>
            </div>
            <span
              className="film-stat"
              data-direction={
                metric === 'Rating change' && f.elo !== null && f.baseline !== null
                  ? Math.sign(stars(f.elo) - f.baseline)
                  : 0
              }
            >
              {stat(f)}
            </span>
            <MetadataTools film={f} quiet />
          </li>
        ))}
      </ul>
      {!films.length && <p>No films match this search.</p>}
      {films.length > pageSize && (
        <div className="pager">
          <button disabled={start === 0} onClick={() => setPage(start / pageSize - 1)}>
            Previous
          </button>
          <span>
            {start + 1}–{Math.min(start + pageSize, films.length)} of {films.length}
          </span>
          <button
            disabled={start + pageSize >= films.length}
            onClick={() => setPage(start / pageSize + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  )
}
