import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { posterCandidates, movieId } from '../application/posters'
import { tmdb } from '../adapters/tmdb'
import type { Film, Identity, Metadata } from '../domain/types'
import { errorText, type Change } from './shared'

export const MetadataContext = createContext<{ change: Change; busy: boolean } | null>(null)

export function SearchTmdb({
  title,
  year,
  onPick,
  automatic = false,
  imdb = '',
  quiet = false,
}: {
  title: string
  year: number | null
  quiet?: boolean
  imdb?: string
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
    if (!provider || (!title && !imdb) || (!automatic && !attempt)) return
    setStatus('Searching TMDB…')
    posterCandidates(provider, title, year, imdb)
      .then(({ matches, exact }) => {
        if (!live) return
        const first = exact ?? matches[0]
        if (automatic && first) {
          pick.current(first, false)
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
  }, [attempt, title, year, automatic, provider, imdb])
  if (!provider || quiet) return null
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
  quiet = false,
  immediate = false,
  onFound,
}: {
  film: Film
  quiet?: boolean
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
    if (!visible || !id || !provider || film.metadata || film.posterOverride || !change) return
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
          if (
            !live ||
            !current ||
            current.metadata ||
            current.posterOverride ||
            (current.tmdb && current.tmdb !== id)
          )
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
  }, [visible, id, confirmed, provider, film.id, film.metadata, film.posterOverride, retry, change])
  if (!provider || film.metadata || film.posterOverride) return null
  return (
    <div ref={host} className="metadata-tools">
      {visible &&
        (!id ? (
          <SearchTmdb
            quiet={quiet}
            automatic
            title={film.title}
            year={film.year}
            imdb={film.imdb}
            onPick={(f, confirmed) => setPicked({ id: f.tmdb, confirmed })}
          />
        ) : quiet ? null : status ? (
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

// A poster correction affects artwork only. Keep all import/export identifiers intact.
export function PosterCorrection({ film }: { film: Film }) {
  const ctx = useContext(MetadataContext)
  const [input, setInput] = useState(''),
    [status, setStatus] = useState(''),
    [loading, setLoading] = useState(false)
  const [open, setOpen] = useState(false)
  const provider = tmdb(),
    id = movieId(input)
  if (!provider || !ctx) return null
  async function apply() {
    if (!provider || !ctx || !id) return
    setLoading(true)
    setStatus('')
    try {
      const m = await provider.details(id)
      if (!m.poster) throw Error('This TMDB film has no poster. Try another link.')
      if (
        await ctx.change(
          (s) => ({
            ...s,
            films: s.films.map((f) =>
              f.id === film.id ? { ...f, posterOverride: { tmdb: id, poster: m.poster } } : f,
            ),
          }),
          true,
        )
      ) {
        setStatus('Poster saved.')
        setInput('')
      }
    } catch (e) {
      setStatus(errorText(e))
    } finally {
      setLoading(false)
    }
  }
  return (
    <div className="poster-correction">
      <button className="text-button" aria-expanded={open} onClick={() => setOpen(!open)}>
        Set exact poster
      </button>
      {open && (
        <>
          <p>
            {film.uri && (
              <>
                <a href={film.uri} target="_blank" rel="noreferrer">
                  Open this film on Letterboxd ↗
                </a>
                .{' '}
              </>
            )}
            {film.uri
              ? 'Follow its TMDB link and paste the movie URL or ID here.'
              : 'Paste the TMDB movie URL or numeric ID for this film.'}
          </p>
          <label>
            TMDB movie URL or ID
            <input value={input} onChange={(e) => setInput(e.target.value)} />
          </label>
          <button disabled={!id || loading || ctx.busy} onClick={() => void apply()}>
            {loading ? 'Loading poster…' : 'Use this poster'}
          </button>
          {status && <small role="status">{status}</small>}
        </>
      )}
    </div>
  )
}
