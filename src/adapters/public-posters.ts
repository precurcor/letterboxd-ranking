// Cinemeta's public Stremio catalog needs no credentials. Matches are artwork only.
type Entry = { name?: string; year?: string | number; releaseInfo?: string; poster?: string }
const cache = new Map<string, { until: number; result: Promise<string> }>()
const waiting: (() => void)[] = []
let active = 0
const normalize = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[&+]/g, 'and')
    .replace(/[^\p{L}\p{N}]/gu, '')

async function search(
  type: 'movie' | 'series',
  title: string,
  year: number | null,
  exactOnly = false,
) {
  const url =
    'https://v3-cinemeta.strem.io/catalog/' +
    type +
    '/top/search=' +
    encodeURIComponent(title) +
    '.json'
  const response = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(7000),
  })
  if (!response.ok) return ''
  const data = await response.json()
  if (!Array.isArray(data.metas)) return ''
  const entries = (data.metas as Entry[]).filter(
    (e) =>
      typeof e?.name === 'string' && typeof e.poster === 'string' && /^https:\/\//.test(e.poster),
  )
  const same = (e: Entry) => normalize(e.name!) === normalize(title)
  const score = (e: Entry) =>
    Number(same(e)) * 2 +
    Number(year !== null && parseInt(String(e.year ?? e.releaseInfo)) === year)
  return (
    entries.filter((e) => !exactOnly || same(e)).sort((a, b) => score(b) - score(a))[0]?.poster ??
    ''
  )
}

async function showPoster(title: string) {
  const response = await fetch(
    'https://api.tvmaze.com/singlesearch/shows?q=' + encodeURIComponent(title),
    {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(7000),
    },
  )
  if (!response.ok) return ''
  const show = await response.json()
  if (typeof show?.name !== 'string' || normalize(show.name) !== normalize(title)) return ''
  const url = show.image?.medium || show.image?.original
  return typeof url === 'string' && url.startsWith('https://static.tvmaze.com/') ? url : ''
}

export function publicPoster(title: string, year: number | null): Promise<string> {
  if (!title.trim()) return Promise.resolve('')
  const key = JSON.stringify([title, year])
  const old = cache.get(key)
  if (old && old.until > Date.now()) return old.result
  const result = (async () => {
    if (active >= 3) await new Promise<void>((resolve) => waiting.push(resolve))
    else active++
    try {
      const parent = title.split(/:\s+/)[0]
      const movie = await search('movie', title, year, parent !== title).catch(() => '')
      if (movie) return movie
      const show = await showPoster(parent).catch(() => '')
      if (show) return show
      return await search('series', parent, year, parent !== title)
    } catch {
      return ''
    } finally {
      const next = waiting.shift()
      if (next) next()
      else active--
    }
  })()
  const entry = { until: Infinity, result }
  cache.set(key, entry)
  void result.then((url) => {
    entry.until = Date.now() + (url ? 86400000 : 60000)
  })
  return result
}
