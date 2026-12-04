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
