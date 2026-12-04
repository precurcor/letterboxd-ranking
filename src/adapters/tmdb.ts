import type { MetadataProvider } from '../application/providers'
import type { Metadata } from '../domain/types'
import { z } from 'zod'

const movie = z.object({
  id: z.number().int().positive(),
  title: z.string(),
  original_title: z.string().optional(),
  release_date: z.string().optional(),
  poster_path: z.string().nullable().optional(),
})
const person = z.object({ id: z.number().int(), name: z.string() })
const details = movie.extend({
  overview: z.string().nullish(),
  runtime: z.number().int().nonnegative().nullable(),
  genres: z.array(person),
  credits: z.object({ cast: z.array(person), crew: z.array(person.extend({ job: z.string() })) }),
})
function poster(path: string | null | undefined) {
  return path && /^\/[\w-]+\.(jpg|png|webp)$/.test(path)
    ? 'https://image.tmdb.org/t/p/w500' + path
    : ''
}
function toMatch(m: z.infer<typeof movie>) {
  return {
    title: m.title,
    originalTitle: m.original_title ?? m.title,
    year: Number(m.release_date?.slice(0, 4)) || null,
    tmdb: String(m.id),
    imdb: '',
    uri: '',
    poster: poster(m.poster_path),
  }
}
export function createTmdb(credential: string, request: typeof fetch = fetch): MetadataProvider {
  let active = 0,
    holdUntil = 0
  const waiters: (() => void)[] = [],
    cache = new Map<string, { expires: number; value: Promise<unknown> }>()
  async function call(path: string, params: Record<string, string> = {}) {
    if (Date.now() < holdUntil)
      throw Error('TMDB is paused. Retry after the cooldown or update the credential.')
    if (active >= 3) await new Promise<void>((resolve) => waiters.push(resolve))
    else active++
    try {
      if (Date.now() < holdUntil) throw Error('TMDB is paused. Try again shortly.')
      const url = new URL('https://api.themoviedb.org/3/' + path)
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v))
      const headers: Record<string, string> = { Accept: 'application/json' }
      if (/^[a-f\d]{32}$/i.test(credential)) url.searchParams.set('api_key', credential)
      else headers.Authorization = 'Bearer ' + credential
      let res: Response
      try {
        res = await request(url, {
          headers,
          signal: AbortSignal.timeout(12000),
          referrerPolicy: 'no-referrer',
          credentials: 'omit',
          redirect: 'error',
        })
      } catch {
        throw Error('TMDB is unreachable. Cached film details remain available.')
      }
      if (res.status === 401 || res.status === 403) {
        holdUntil = Date.now() + 60000
        throw Error('TMDB rejected the credential. Update it in Settings.')
      }
      if (res.status === 429) {
        holdUntil = Date.now() + 1000 * Math.max(1, Number(res.headers.get('Retry-After')) || 30)
        throw Error('TMDB rate limit reached. Retry after the cooldown.')
      }
      if (!res.ok) throw Error('TMDB request failed (HTTP ' + res.status + ').')
      return (await res.json()) as unknown
    } finally {
      const next = waiters.shift()
      if (next) next()
      else active--
    }
  }
  function cached<T>(k: string, load: () => Promise<T>): Promise<T> {
    const old = cache.get(k)
    if (old && old.expires > Date.now()) return old.value as Promise<T>
    const entry = { expires: Date.now() + 3600_000, value: load() }
    cache.set(k, entry)
    entry.value.catch(() => {
      entry.expires = Date.now() + 5000
    })
    return entry.value
  }
  return {
    search: (title, year) =>
      cached(JSON.stringify([title, year]), async () => {
        const data = z
          .object({
            results: z.array(movie),
            total_pages: z.number().int().nonnegative().optional(),
          })
          .parse(
            await call('search/movie', {
              query: title,
              ...(year ? { primary_release_year: String(year) } : {}),
            }),
          )
        return {
          complete: data.total_pages === 1 || (data.total_pages === 0 && !data.results.length),
          matches: data.results.map(toMatch),
        }
      }),
    alternativeTitles: (id) =>
      cached('titles/' + id, async () => {
        if (!/^[1-9]\d*$/.test(id)) throw Error('Invalid TMDB ID.')
        const data = z
          .object({ titles: z.array(z.object({ title: z.string() })) })
          .parse(await call('movie/' + id + '/alternative_titles'))
        return data.titles.map((t) => t.title)
      }),
    findImdb: (id) =>
      cached('imdb/' + id, async () => {
        if (!/^tt\d{7,}$/.test(id)) throw Error('Invalid IMDb title ID.')
        const data = z
          .object({ movie_results: z.array(movie) })
          .parse(await call('find/' + id, { external_source: 'imdb_id' }))
        return data.movie_results.length === 1 ? toMatch(data.movie_results[0]) : null
      }),
    details: (id) =>
      cached('id/' + id, async (): Promise<Metadata> => {
        if (!/^[1-9]\d*$/.test(id)) throw Error('Invalid TMDB ID.')
        const m = details.parse(await call('movie/' + id, { append_to_response: 'credits' }))
        if (String(m.id) !== id) throw Error('TMDB returned a different film identity.')
        return {
          id: m.id,
          poster: poster(m.poster_path),
          synopsis: m.overview ?? '',
          runtime: m.runtime ?? 0,
          genres: m.genres,
          cast: m.credits.cast.slice(0, 10),
          directors: m.credits.crew
            .filter((c) => c.job === 'Director')
            .map(({ id, name }) => ({ id, name })),
        }
      }),
  }
}
let provider: MetadataProvider | null = null
export const tmdb = () => provider
export const setCredential = (value: string) => {
  provider = value.trim() ? createTmdb(value.trim()) : null
}
