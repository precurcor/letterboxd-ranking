import type { MetadataProvider, MovieMatch } from './providers'
import type { Film } from '../domain/types'

export const posterFor = (f: Film) => f.posterOverride?.poster || f.metadata?.poster || ''

function titleKey(title: string) {
  return title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export async function posterCandidates(
  provider: MetadataProvider,
  title: string,
  year: number | null,
  imdb = '',
) {
  if (imdb) {
    const exact = await provider.findImdb(imdb)
    if (exact) return { exact, matches: [exact] }
  }
  let { matches, complete } = await provider.search(title, year)
  const key = titleKey(title)
  const sameTitle = (f: MovieMatch) =>
    !!key && [f.title, f.originalTitle].some((t) => titleKey(t) === key)
  if (year && !matches.some(sameTitle)) {
    const broad = await provider.search(title, null)
    const combined = new Map(matches.map((f) => [f.tmdb, f]))
    broad.matches.forEach((f) => combined.set(f.tmdb, f))
    matches = [...combined.values()]
    complete = complete && broad.complete
  }
  let exact = matches.filter((f) => year !== null && f.year === year && sameTitle(f))
  if (!imdb && key && year && complete && !exact.length) {
    const sameYear = matches.filter((m) => m.year === year)
    // Bound extra lookups. A failed alias lookup leaves the whole set for manual review.
    if (sameYear.length && sameYear.length <= 3) {
      const aliases = await Promise.allSettled(
        sameYear.map((m) => provider.alternativeTitles(m.tmdb)),
      )
      if (aliases.every((a) => a.status === 'fulfilled'))
        exact = sameYear.filter((_, i) => aliases[i].value.some((t) => titleKey(t) === key))
    }
  }
  matches.sort(
    (a, b) =>
      Number(sameTitle(b)) - Number(sameTitle(a)) ||
      (year ? Math.abs((a.year ?? 0) - year) - Math.abs((b.year ?? 0) - year) : 0),
  )
  return { exact: !imdb && complete && exact.length === 1 ? exact[0] : null, matches }
}

export function movieId(input: string) {
  const value = input.trim()
  if (/^[1-9]\d*$/.test(value)) return value
  try {
    const u = new URL(value)
    if (u.protocol === 'https:' && ['www.themoviedb.org', 'themoviedb.org'].includes(u.host))
      return u.pathname.match(/^\/movie\/([1-9]\d*)(?:-[^/]*)?\/?$/)?.[1] ?? ''
  } catch {
    /* An incomplete link is editable. */
  }
  return ''
}
