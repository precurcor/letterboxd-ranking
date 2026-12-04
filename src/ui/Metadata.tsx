import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { tmdb } from '../adapters/tmdb'
import type { Film, Identity, Metadata } from '../domain/types'
import { errorText, type Change } from './shared'

export const MetadataContext = createContext<{ change: Change; busy: boolean } | null>(null)

export function SearchTmdb({
  title,
  year,
  onPick,
  automatic = false,
}: {
  title: string
  year: number | null
  automatic?: boolean
  onPick: (f: Identity, confirmed: boolean) => void
}) {
  const [results, setResults] = useState<Identity[]>([]),
    [status, setStatus] = useState(''),
    [attempt, setAttempt] = useState(0)
  const provider = tmdb(),
    pick = useRef(onPick)
  pick.current = onPick
  useEffect(() => {
    let live = true
    setResults([])
    setStatus('')
    if (!provider || !title || (!automatic && !attempt)) return
    setStatus('Searching TMDB…')
    provider
      .search(title, year)
      .then(({ matches, complete }) => {
        if (!live) return
        const normalize = (s: string) => s.normalize('NFC').trim().toLowerCase()
        if (
          automatic &&
          complete &&
          matches.length === 1 &&
          year !== null &&
          matches[0].year === year &&
          normalize(matches[0].title) === normalize(title)
        ) {
          pick.current(matches[0], false)
          return
        }
        setResults(matches)
        setStatus(
          matches.length ? 'Choose the matching film.' : 'No TMDB match for this title and year.',
        )
      })
      .catch((e) => {
        if (live) setStatus(errorText(e))
      })
    return () => {
      live = false
    }
  }, [attempt, title, year, automatic, provider])
  if (!provider) return null
  return (
    <div className="lookup">
      {status && <small role="status">{status}</small>}
      {!!results.length && (
        <select
          aria-label="Choose TMDB result"
          value=""
          onChange={(e) => {
            const f = results.find((f) => f.tmdb === e.target.value)
            if (f) {
              pick.current(f, true)
              setResults([])
              setStatus('')
            }
          }}
        >
          <option value="">Select a result</option>
          {results.map((f) => (
            <option key={f.tmdb} value={f.tmdb}>
              {f.title} ({f.year ?? 'year unknown'}) · #{f.tmdb}
            </option>
          ))}
        </select>
      )}
      {status !== 'Searching TMDB…' && !results.length && (
        <button type="button" disabled={!title} onClick={() => setAttempt((n) => n + 1)}>
          {status ? 'Retry search' : 'Search TMDB'}
        </button>
      )}
    </div>
  )
}

export function MetadataTools({
  film,
  immediate = false,
  onFound,
}: {
  film: Film
  immediate?: boolean
  onFound?: (m: Metadata, confirmed: boolean) => void
}) {
  const ctx = useContext(MetadataContext),
    host = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(immediate),
    [picked, setPicked] = useState<{ id: string; confirmed: boolean } | null>(null),
    [status, setStatus] = useState(''),
    [retry, setRetry] = useState(0)
  const id = film.tmdb || picked?.id,
    confirmed = !!film.tmdb || !!picked?.confirmed,
    provider = tmdb()
  const change = ctx?.change,
    found = useRef(onFound)
  found.current = onFound
  useEffect(() => {
    if (!host.current || visible || !provider) return
    const obs = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setVisible(true)
        obs.disconnect()
      }
    })
    obs.observe(host.current)
    return () => obs.disconnect()
  }, [visible, provider])
  useEffect(() => {
    if (!visible || !id || !provider || film.metadata || !change) return
    let live = true
    setStatus('')
    provider
      .details(id)
      .then(async (m) => {
        if (!live) return
        if (found.current) {
          found.current(m, confirmed)
          return
        }
        const saved = await change((s) => {
          const current = s.films.find((f) => f.id === film.id)
          if (!live || !current || current.metadata || (current.tmdb && current.tmdb !== id))
            return s
          if (confirmed && s.films.some((f) => f.id !== current.id && f.tmdb === id))
            throw Error('This TMDB identity is already linked to another film.')
          return {
            ...s,
            films: s.films.map((f) =>
              f === current ? { ...f, metadata: m, tmdb: confirmed ? id : f.tmdb } : f,
            ),
          }
        }, true)
        if (live && !saved) setStatus('Could not save these film details.')
      })
      .catch((e) => {
        if (live) setStatus(errorText(e))
      })
    return () => {
      live = false
    }
  }, [visible, id, confirmed, provider, film.id, film.metadata, retry, change])
  if (!provider || film.metadata) return null
  return (
    <div ref={host} className="metadata-tools">
      {visible &&
        (!id ? (
          <SearchTmdb
            automatic
            title={film.title}
            year={film.year}
            onPick={(f, confirmed) => setPicked({ id: f.tmdb, confirmed })}
          />
        ) : status ? (
          <>
            <small role="status">{status}</small>
            <button onClick={() => setRetry((n) => n + 1)}>Retry details</button>
          </>
        ) : (
          <small>Loading film details…</small>
        ))}
    </div>
  )
}
