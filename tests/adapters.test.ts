import { it, expect, vi } from 'vitest'
import { ZipWriter, Uint8ArrayWriter, TextReader } from '@zip.js/zip.js'
import { csvSource, csvTarget, readSheets } from '../src/adapters/csv'
import { IdentityIndex, uriKey } from '../src/domain/identity'
import { importLibrary } from '../src/application/library'
import { empty } from '../src/domain/types'
import { createTmdb } from '../src/adapters/tmdb'
import { film } from './fixtures/model'
it('preserves conflicting exact IDs as distinct films and flags ambiguous fallbacks', () => {
  const rows = 'Title,Year,tmdbID,Rating\nTwin,2000,1,2\nTwin,2000,2,5\nTwin,2000,,2'
  const p = readSheets([{ text: rows, watched: false }])
  expect(p.rows).toHaveLength(2)
  expect(p.conflicts).toBe(1)
  expect(() => importLibrary(empty(), p)).toThrow()
  expect(uriKey('https://www.letterboxd.com/film/synthetic/')).toBe('letterboxd.com/film/synthetic')
  expect(uriKey('https://letterboxd.com.evil.invalid/film/synthetic')).toBe('')
  expect(uriKey('https://boxd.it/aB')).not.toBe(uriKey('https://boxd.it/Ab'))
  const a = { ...film('a'), uri: 'https://boxd.it/abc', tmdb: '17' }
  expect(() => new IdentityIndex([a]).find({ ...a, tmdb: '19' })).toThrow()
})
it('reads a nested ZIP, ignores personal files and rejects malformed or duplicate archive input', async () => {
  const make = async (names: string[]) => {
    const writer = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false })
    for (const n of names)
      await writer.add(
        n,
        new TextReader(n.includes('ratings') ? 'Name,Year,Rating\nDemo,2001,3' : 'ignored'),
      )
    return new File([new Uint8Array(await writer.close()).buffer], 'test.zip')
  }
  expect(
    (await csvSource.read(await make(['export/ratings.csv', 'profile.csv', 'diary.csv']))).rows,
  ).toHaveLength(1)
  await expect(csvSource.read(await make(['a/ratings.csv', 'b/ratings.csv']))).rejects.toThrow(
    /Multiple copies/,
  )
  await expect(csvSource.read(new File(['broken'], 'x.zip'))).rejects.toThrow()
  await expect(csvSource.read(new File(['Name,Rating\n"unterminated,4'], 'x.csv'))).rejects.toThrow(
    /Invalid CSV/,
  )
})
it('splits Unicode exports on complete rows under one million bytes with a header per file', () => {
  const row = { ...film('t'), title: '映画'.repeat(150), stars: 4 }
  const files = csvTarget.encode(Array.from({ length: 2300 }, () => row))
  expect(files.length).toBeGreaterThan(1)
  for (const f of files) {
    expect(Buffer.byteLength(f)).toBeLessThanOrEqual(1_000_000)
    expect(f.split('\r\n')[0]).toBe('LetterboxdURI,tmdbID,imdbID,Title,Year,Rating')
  }
  expect(files.reduce((n, f) => n + f.split('\r\n').length - 2, 0)).toBe(2300)
  expect(csvTarget.encode([{ ...row, tmdb: '9', title: '=sum(2)' }])[0]).not.toContain('sum(')
})
it('keeps metadata optional and disambiguates searches with scoped requests', async () => {
  const fake = vi.fn(async (input: RequestInfo | URL, opts?: RequestInit) => {
    expect(new Headers(opts?.headers).get('Authorization')).toBe('Bearer synthetic-test-only')
    const u = new URL(String(input))
    expect(u.origin).toBe('https://api.themoviedb.org')
    expect(u.search).not.toContain('synthetic-test-only')
    if (u.pathname.endsWith('search/movie'))
      return Response.json({
        results: [
          { id: 1, title: 'Twin', release_date: '2001-02-01', poster_path: null },
          { id: 2, title: 'Twin', release_date: '2002-02-01', poster_path: null },
        ],
      })
    return Response.json({
      title: 'Twin',
      id: 1,
      genres: [],
      overview: 'Synthetic synopsis',
      runtime: 92,
      poster_path: null,
      credits: { cast: [], crew: [{ name: 'A Director', id: 8, job: 'Director' }] },
    })
  })
  const p = createTmdb('synthetic-test-only', fake)
  expect((await p.search('Twin', null)).matches).toHaveLength(2)
  const m = await p.details('1')
  expect(m.poster).toBe('')
  expect(m.directors[0].name).toBe('A Director')
  await p.details('1')
  expect(fake).toHaveBeenCalledTimes(2)
})
it('surfaces invalid token, network failure and rate limits with bounded retries', async () => {
  for (const [status, msg] of [
    [401, 'rejected'],
    [429, 'rate limit'],
    [503, '503'],
  ] as const) {
    const fake = vi.fn(async () => new Response('', { status }))
    const p = createTmdb('fixture', fake)
    await expect(p.details('1')).rejects.toThrow(msg)
    await expect(p.details('1')).rejects.toThrow()
    expect(fake).toHaveBeenCalledTimes(1)
    if (status === 429) {
      await expect(p.details('2')).rejects.toThrow(/paused/)
      expect(fake).toHaveBeenCalledTimes(1)
    }
  }
  await expect(
    createTmdb('fixture', async () => {
      throw Error('network')
    }).details('1'),
  ).rejects.toThrow(/unreachable/)
})
it('keeps ID-only rows distinct and flags ambiguous title-only records regardless of input order', () => {
  const csv = (text: string) => readSheets([{ text, watched: false }])
  const p = csv('tmdbID,imdbID,Rating\n3,,4\n,tt1234567,3')
  expect(p.rows).toHaveLength(2)
  expect(p.conflicts).toBe(0)
  const q = csv('Title,Year,tmdbID,Rating\nTwin,2001,,3\nTwin,2001,12,3\nTwin,2001,13,3')
  expect(q.rows).toHaveLength(2)
  expect(q.conflicts).toBe(1)
})
it('rejects oversized row counts before accumulating an unrestricted import', () => {
  expect(() =>
    readSheets([{ watched: false, text: 'Title,Rating\n' + 'Film,3\n'.repeat(50001) }]),
  ).toThrow(/50,000/)
})

it('uses the documented external ID and alternative-title endpoints for poster identity', async () => {
  const paths: string[] = []
  const p = createTmdb('fixture', async (input) => {
    const u = new URL(String(input))
    paths.push(u.pathname + u.search)
    return Response.json(
      u.pathname.includes('/find/')
        ? {
            movie_results: [
              {
                id: 42,
                title: 'Display title',
                original_title: 'Original',
                release_date: '2001-01-01',
              },
            ],
          }
        : { titles: [{ iso_3166_1: 'GB', title: 'Alternative' }] },
    )
  })
  expect((await p.findImdb('tt1234567'))?.originalTitle).toBe('Original')
  expect(await p.alternativeTitles('42')).toEqual(['Alternative'])
  expect(paths).toEqual([
    '/3/find/tt1234567?external_source=imdb_id',
    '/3/movie/42/alternative_titles',
  ])
})
