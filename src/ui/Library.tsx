import { tmdb } from '../adapters/tmdb'
import { posterFor } from '../application/posters'
import { MetadataTools, PosterCorrection } from './Metadata'
import { useMemo, useState } from 'react'
import { Search, Film as FilmIcon } from 'lucide-react'
import { editFilm, titleOf } from '../application/library'
import { elo, stars } from '../domain/elo'
import { tracks, uncertainty } from '../domain/match'
import { Empty, fmt, Heading, StarSelect, UndoButton, type PageProps } from './shared'
export default function LibraryPage(props: PageProps) {
  const { s, change, busy } = props,
    [query, setQuery] = useState(''),
    [sort, setSort] = useState('Title'),
    [limit, setLimit] = useState(100)
  const stats = useMemo(() => tracks(s.votes), [s.votes])
  const collection = s.films.filter((f) => !f.removed)
  const films = collection
    .filter((f) => titleOf(f).toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => {
      switch (sort) {
        case 'Title':
          return titleOf(a).localeCompare(titleOf(b))
        case 'Year':
          return (b.year ?? 0) - (a.year ?? 0)
        case 'Original':
          return (b.baseline ?? 0) - (a.baseline ?? 0)
        case 'Comparisons':
          return (stats.get(b.id)?.count ?? 0) - (stats.get(a.id)?.count ?? 0)
        case 'Uncertainty':
          return uncertainty(stats.get(b.id)) - uncertainty(stats.get(a.id))
        default:
          return (b.elo ?? -Infinity) - (a.elo ?? -Infinity)
      }
    })
  return (
    <>
      <Heading title="Film library" action={<UndoButton {...props} />}>
        {collection.length} films in your collection
        {!tmdb() && collection.length > 0 && (
          <>
            {' '}
            · <a href="#settings">Enable TMDB posters</a>
          </>
        )}
      </Heading>
      <div className="toolbar">
        <label className="search">
          <Search size={16} />
          <input
            aria-label="Search films"
            placeholder="Search films…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select aria-label="Sort library" value={sort} onChange={(e) => setSort(e.target.value)}>
          {['Title', 'Year', 'Original', 'Current stars', 'Elo', 'Comparisons', 'Uncertainty'].map(
            (x) => (
              <option key={x}>{x}</option>
            ),
          )}
        </select>
      </div>
      {!films.length ? (
        <Empty title={collection.length ? 'No matching films' : 'Your library is empty'}>
          <a href="#files">Import a collection →</a>
        </Empty>
      ) : (
        <div className="panel scroll">
          <table>
            <thead>
              <tr>
                {['Film', 'Original', 'Current', 'Elo', 'Votes', 'Locked', 'Excluded'].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {films.slice(0, limit).map((f) => (
                <tr key={f.id}>
                  <td>
                    <div className="library-film">
                      <span className="library-poster">
                        <FilmIcon size={16} />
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
                      </span>
                      <div>
                        <details>
                          <summary>
                            {titleOf(f)} <small>{f.year}</small>
                          </summary>

                          {f.metadata && (
                            <p>
                              {f.metadata.directors.map((c) => c.name).join(', ')} ·{' '}
                              {f.metadata.runtime} min · {f.metadata.synopsis}
                            </p>
                          )}
                          <p>
                            {stats.get(f.id)?.opponents.size ?? 0} distinct opponents · uncertainty{' '}
                            {uncertainty(stats.get(f.id)).toFixed(2)} (heuristic)
                          </p>
                          {f.uri && (
                            <a href={f.uri} target="_blank" rel="noreferrer">
                              Letterboxd ↗
                            </a>
                          )}
                          <p>Recent comparison scores</p>
                          <ol>
                            {s.votes
                              .filter((v) => v.left === f.id || v.right === f.id)
                              .slice(-5)
                              .map((v, i) => (
                                <li key={i}>
                                  {fmt(v.before[Number(v.right === f.id)])} →{' '}
                                  {fmt(v.after[Number(v.right === f.id)])}
                                </li>
                              ))}
                          </ol>
                          {f.baseline !== null && (
                            <button
                              disabled={f.locked || busy}
                              onClick={() =>
                                void change((st) =>
                                  editFilm(st, f.id, { elo: elo(f.baseline!) }, 'reset rating'),
                                )
                              }
                            >
                              Reset to original
                            </button>
                          )}
                          <PosterCorrection film={f} />
                        </details>
                        <MetadataTools film={f} />
                      </div>
                    </div>
                  </td>
                  <td>{fmt(f.baseline)}</td>
                  <td>
                    <StarSelect
                      label={'Rating for ' + titleOf(f)}
                      value={f.elo === null ? null : stars(f.elo)}
                      blank
                      disabled={busy || f.locked}
                      onChange={(n) =>
                        void change((st) => editFilm(st, f.id, { elo: elo(n) }, 'manual rating'))
                      }
                    />
                  </td>
                  <td>{fmt(f.elo)}</td>
                  <td>{stats.get(f.id)?.count ?? 0}</td>
                  {(['locked', 'excluded'] as const).map((k) => (
                    <td key={k}>
                      <input
                        aria-label={k + ' ' + titleOf(f)}
                        type="checkbox"
                        checked={f[k]}
                        disabled={busy}
                        onChange={() =>
                          void change((st) => editFilm(st, f.id, { [k]: !f[k] }, k + ' change'))
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {films.length > limit && (
            <button onClick={() => setLimit(limit + 100)}>Show more films</button>
          )}
        </div>
      )}
    </>
  )
}
