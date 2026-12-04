import { useState } from 'react'
import { setRemoved, titleOf } from '../application/library'
import { type Film } from '../domain/types'
import { type PageProps } from './shared'

function filmLabel(f: Film) {
  return titleOf(f) + (f.year ? ' (' + f.year + ')' : '')
}

export function RemovalChecklist({ s, change, busy }: Pick<PageProps, 's' | 'change' | 'busy'>) {
  const removed = s.films.filter((f) => f.removed)
  if (!removed.length) return null
  return (
    <section className="panel">
      <h2>
        Letterboxd removal checklist <span className="count">{removed.length}</span>
      </h2>
      <p>
        CSV imports mark films watched. Open each film on Letterboxd, clear its star rating, then
        clear Watched. Check any diary entries separately. Tick the film here when you finish.
      </p>
      <ul className="removal-list">
        {removed.map((f) => (
          <li key={f.id}>
            <label className="check">
              <input
                type="checkbox"
                checked={!!f.removed?.reviewed}
                disabled={busy}
                aria-label={'Reviewed ' + filmLabel(f)}
                onChange={(e) => {
                  const reviewed = e.target.checked
                  void change((st) => ({
                    ...st,
                    films: st.films.map((item) =>
                      item.id === f.id && item.removed
                        ? { ...item, removed: { ...item.removed, reviewed } }
                        : item,
                    ),
                  }))
                }}
              />{' '}
              {filmLabel(f)}
            </label>
            <a
              href={
                f.uri ||
                'https://letterboxd.com/search/films/' + encodeURIComponent(filmLabel(f)) + '/'
              }
              target="_blank"
              rel="noreferrer"
            >
              {f.uri ? 'Open film' : 'Find film'} ↗
            </a>
            <button
              disabled={busy}
              onClick={() => void change((st) => setRemoved(st, f.id, false))}
            >
              Restore locally
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function RemoveFilmSettings(props: PageProps) {
  const { s, busy, change, report } = props
  const [query, setQuery] = useState(''),
    [selected, setSelected] = useState('')
  const films = s.films
    .filter((f) => !f.removed && filmLabel(f).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => filmLabel(a).localeCompare(filmLabel(b)))
  const film = films.find((f) => f.id === selected)
  return (
    <>
      <section className="panel">
        <h2>Remove a film from ratings</h2>
        <p>
          Remove a film from your local collection and future comparisons. You can restore its exact
          rating here.
        </p>
        <div className="toolbar">
          <input
            aria-label="Find film to remove"
            type="search"
            placeholder="Find a film…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Film to remove"
            value={film?.id ?? ''}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value="">Select a film</option>
            {films.map((f) => (
              <option key={f.id} value={f.id}>
                {filmLabel(f)}
                {f.locked ? ' · Locked' : ''}
              </option>
            ))}
          </select>
          <button
            disabled={busy || !film || film.locked}
            onClick={async () => {
              if (film && (await change((st) => setRemoved(st, film.id, true)))) {
                report(filmLabel(film) + ' removed locally. See the Letterboxd checklist below.')
                setSelected('')
              }
            }}
          >
            Remove from ratings
          </button>
        </div>
        {film?.locked && <small>Unlock this film in Library first.</small>}
      </section>
      <RemovalChecklist {...props} />
    </>
  )
}
