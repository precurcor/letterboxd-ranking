import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { tmdb } from '../adapters/tmdb'
import type { Film, Identity, Metadata } from '../domain/types'
import { errorText, type Change } from './shared'
export const MetadataContext = createContext<{ change: Change; busy: boolean } | null>(null)
export function SearchTmdb({
  title,
  year,
  onPick,
}: {
  title: string
  year: number | null
  onPick: (f: Identity) => void
}) {
  const [results, setResults] = useState<Identity[] | null>(null),
    [status, setStatus] = useState(''),
    [pending, setPending] = useState(false)
  const provider = tmdb()
  if (!provider) return null
  return (
    <div className="lookup">
      <button
        type="button"
        disabled={!title || pending}
        onClick={async () => {
          setPending(true)
          setResults(null)
          setStatus('')
          try {
            const r = await provider.search(title, year)
            setResults(r)
            if (!r.length) setStatus('No TMDB matches. Manual entry is available.')
          } catch (e) {
            setStatus(errorText(e))
          } finally {
            setPending(false)
          }
        }}
      >
        {pending ? 'Searching…' : 'Search TMDB'}
      </button>
      {status && <small role="status">{status}</small>}
      {!!results?.length && (
        <label>
          Choose the matching film
          <select
            aria-label="Choose TMDB result"
            value=""
            onChange={(e) => {
              const f = results.find((f) => f.tmdb === e.target.value)
              if (f) {
                onPick(f)
                setResults(null)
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
        </label>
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
  onFound?: (m: Metadata) => void
}) {
  const ctx = useContext(MetadataContext),
    host = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(immediate),
    [picked, setPicked] = useState(''),
    [status, setStatus] = useState(''),
    [retry, setRetry] = useState(0),
    [ready, setReady] = useState<Metadata | null>(null)
  const id = picked || film.tmdb,
    provider = tmdb()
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
    if (!visible || !id || !provider || film.metadata) return
    let live = true
    provider
      .details(id)
      .then((m) => {
        if (live) {
          setReady(m)
          setStatus('')
        }
      })
      .catch((e) => {
        if (live) setStatus(errorText(e))
      })
    return () => {
      live = false
    }
  }, [visible, id, provider, film.metadata, retry])
  useEffect(() => {
    if (!ready || !ctx || ctx.busy) return
    setReady(null)
    if (onFound) {
      onFound(ready)
      return
    }
    void ctx.change((s) => {
      const current = s.films.find((f) => f.id === film.id)
      if (!current || current.metadata) return s
      if (s.films.some((f) => f.id !== current.id && f.tmdb === String(ready.id)))
        throw Error('This TMDB identity is already linked to another film.')
      return {
        ...s,
        films: s.films.map((f) =>
          f === current ? { ...f, tmdb: String(ready.id), metadata: ready } : f,
        ),
      }
    })
  }, [ready, ctx, film.id, onFound])
  if (!provider || film.metadata) return null
  return (
    <div ref={host} className="metadata-tools">
      {!id ? (
        <SearchTmdb title={film.title} year={film.year} onPick={(f) => setPicked(f.tmdb)} />
      ) : status ? (
        <>
          <small>{status}</small>
          <button
            onClick={() => {
              setStatus('')
              setRetry((v) => v + 1)
            }}
          >
            Retry details
          </button>
        </>
      ) : (
        <small>Loading film details…</small>
      )}
    </div>
  )
}
