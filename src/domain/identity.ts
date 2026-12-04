import type { Identity } from './types'
export function uriKey(raw: string) {
  try {
    const u = new URL(raw)
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password || u.port) return ''
    const host = u.hostname.toLowerCase().replace(/^www\./, '')
    const path = u.pathname.replace(/\/$/, '')
    if (host === 'letterboxd.com' && /^\/film\/[\w%-]+$/i.test(path))
      return host + path.toLowerCase()
    if (host === 'boxd.it' && /^\/[A-Za-z0-9]+$/.test(path)) return host + path
  } catch {
    /* Missing or invalid URI. */
  }
  return ''
}
export function checkIdentity(f: Identity) {
  if (f.uri && !uriKey(f.uri)) throw Error('Use a Letterboxd film URI or boxd.it film link.')
  if (f.tmdb && !/^[1-9]\d*$/.test(f.tmdb)) throw Error('Invalid TMDB movie ID.')
  if (f.imdb && !/^tt\d{7,}$/.test(f.imdb)) throw Error('Invalid IMDb title ID.')
  if (f.year !== null && (!Number.isInteger(f.year) || f.year < 1800 || f.year > 9999))
    throw Error('Invalid release year.')
  if (!f.title.trim() && !f.uri && !f.tmdb && !f.imdb)
    throw Error('A title or film identifier is required.')
}
const keys = (f: Identity) =>
  [uriKey(f.uri), f.tmdb && 'tmdb/' + f.tmdb, f.imdb && 'imdb/' + f.imdb].filter(Boolean)
const nameKey = (f: Identity) =>
  JSON.stringify([f.title.trim().normalize('NFC').toLowerCase(), f.year])
export class IdentityIndex<T extends Identity> {
  private exact = new Map<string, Set<T>>()
  private names = new Map<string, Set<T>>()
  constructor(films: T[] = []) {
    films.forEach((f) => this.add(f))
  }
  add(f: T) {
    for (const [map, k] of [
      ...keys(f).map((k) => [this.exact, k] as const),
      [this.names, nameKey(f)] as const,
    ]) {
      const group = map.get(k) ?? new Set<T>()
      group.add(f)
      map.set(k, group)
    }
  }
  find(f: Identity): T | undefined {
    const ids = keys(f),
      hits = new Set(ids.flatMap((k) => [...(this.exact.get(k) ?? [])]))
    if (hits.size > 1) throw Error('Identifiers match multiple films.')
    const hit = [...hits][0]
    const clashes = (x: T) =>
      (f.tmdb && x.tmdb && f.tmdb !== x.tmdb) ||
      (f.imdb && x.imdb && f.imdb !== x.imdb) ||
      (f.uri && x.uri && uriKey(f.uri) !== uriKey(x.uri))
    if (hit) {
      if (clashes(hit)) throw Error('Conflicting film identifiers.')
      return hit
    }
    if (!f.title.trim()) return undefined
    const names = [...(this.names.get(nameKey(f)) ?? [])]
    if (!f.year) {
      if (names.length && (!ids.length || names.some((x) => !keys(x).length)))
        throw Error('A matching title needs a year or exact identifier.')
      return undefined
    }
    const compatible = names.filter((x) => !clashes(x))
    if (compatible.length > 1)
      throw Error('Ambiguous title and year. Supply an exact film identifier.')
    return compatible[0]
  }
}
