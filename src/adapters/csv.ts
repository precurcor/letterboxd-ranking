import Papa from 'papaparse'
import { BlobReader, ZipReader } from '@zip.js/zip.js'
import { IdentityIndex, checkIdentity } from '../domain/identity'
import { bins } from '../domain/elo'
import type { RatingRow } from '../domain/types'
import type {
  ImportPreview,
  RatingImportSource,
  RatingExportTarget,
} from '../application/providers'

export const limits = { input: 25_000_000, expanded: 100_000_000, rows: 50_000, output: 1_000_000 }
const header = ['LetterboxdURI', 'tmdbID', 'imdbID', 'Title', 'Year', 'Rating']
const clean = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[\s_-]/g, '')
type Sheet = { text: string; watched: boolean }
export function readSheets(sheets: Sheet[]): ImportPreview {
  const preview: ImportPreview = {
    rows: [],
    watchedOnly: true,
    skipped: 0,
    conflicts: 0,
    duplicates: 0,
    issues: [],
  }
  const index = new IdentityIndex<RatingRow>()
  let total = 0
  function issue(row: number, e: unknown) {
    if (preview.issues.length < 100)
      preview.issues.push('Row ' + row + ' · ' + (e instanceof Error ? e.message : String(e)))
  }
  const pending: { row: RatingRow; line: number }[] = []
  for (const sheet of sheets) {
    let cols: string[] | null = null,
      watched = false,
      line = 0
    Papa.parse<string[]>(sheet.text.replace(/^\uFEFF/, ''), {
      skipEmptyLines: 'greedy',
      delimiter: ',',
      step(record, parser) {
        line++
        if (record.errors.length) {
          parser.abort()
          throw Error('Invalid CSV: ' + record.errors[0].message)
        }
        const cells = record.data
        if (cols === null) {
          cols = cells.map(clean)
          if (
            !cols.some((c) =>
              ['name', 'title', 'letterboxduri', 'url', 'tmdbid', 'imdbid'].includes(c),
            )
          )
            throw Error('Missing film identity headers.')
          if (new Set(cols).size !== cols.length) throw Error('Duplicate CSV headers.')
          watched = sheet.watched || !cols.some((c) => ['rating', 'rating10'].includes(c))
          if (!watched) preview.watchedOnly = false
          return
        }
        if (++total > limits.rows) {
          parser.abort()
          throw Error('Import exceeds 50,000 rows.')
        }
        try {
          if (cells.length !== cols.length) throw Error('Column count differs from header.')
          const headers = cols
          const get = (...aliases: string[]) =>
            aliases.map((k) => cells[headers.indexOf(k)]?.trim()).find(Boolean) ?? ''
          const five = get('rating'),
            ten = get('rating10')
          const rating = watched ? null : five ? Number(five) : ten ? Number(ten) / 2 : null
          if (!watched && five && ten && Number(five) !== Number(ten) / 2)
            throw Error('Rating and Rating10 disagree.')
          if (rating !== null && !bins.includes(rating))
            throw Error('Rating must be a half-star value from 0.5 to 5.')
          const year = get('year')
          const row = {
            title: get('name', 'title'),
            year: year ? Number(year) : null,
            uri: get('letterboxduri', 'url'),
            tmdb: get('tmdbid'),
            imdb: get('imdbid'),
            stars: rating,
          }
          checkIdentity(row)
          pending.push({ row, line })
        } catch (e) {
          preview.skipped++
          issue(line, e)
        }
      },
    })
    if (cols === null) throw Error('Empty CSV file.')
  }
  // Resolve keyed rows first so input order cannot attach an unidentified row
  // to the first of two distinct films with the same title and release year.
  const strength = (r: RatingRow) => [r.uri, r.tmdb, r.imdb].filter(Boolean).length
  pending.sort((a, b) => strength(b.row) - strength(a.row))
  for (const { row, line } of pending) {
    try {
      const prior = index.find(row)
      if (prior) {
        if (row.stars !== null && prior.stars !== null && row.stars !== prior.stars)
          throw Error('Duplicate film has conflicting ratings.')
        prior.stars ??= row.stars
        prior.uri ||= row.uri
        prior.tmdb ||= row.tmdb
        prior.imdb ||= row.imdb
        prior.title ||= row.title
        prior.year ??= row.year
        index.add(prior)
        preview.duplicates++
      } else {
        preview.rows.push(row)
        index.add(row)
      }
    } catch (e) {
      preview.conflicts++
      issue(line, e)
    }
  }
  return preview
}
async function unzip(file: File): Promise<Sheet[]> {
  const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false })
  try {
    const sheets: Sheet[] = [],
      names = new Set<string>()
    let declared = 0,
      actual = 0,
      count = 0
    for await (const e of reader.getEntriesGenerator()) {
      if (++count > 10000 || (declared += e.uncompressedSize) > limits.expanded)
        throw Error('Archive expansion limit exceeded.')
      if (e.directory || e.filename.split('/').includes('__MACOSX')) continue
      const name = e.filename.split('/').at(-1)?.toLowerCase() ?? ''
      if (!['ratings.csv', 'watched.csv'].includes(name)) continue
      if (names.has(name))
        throw Error('Multiple copies of ' + name + '. Select the intended CSV directly.')
      names.add(name)
      const decoder = new TextDecoder('utf-8', { fatal: true }),
        parts: string[] = []
      await e.getData(
        new WritableStream<Uint8Array>({
          write(chunk) {
            actual += chunk.length
            if (actual > limits.expanded) throw Error('Archive expansion limit exceeded.')
            parts.push(decoder.decode(chunk, { stream: true }))
          },
        }),
        { checkSignature: true, useWebWorkers: false },
      )
      parts.push(decoder.decode())
      sheets.push({ text: parts.join(''), watched: name === 'watched.csv' })
    }
    if (!sheets.length) throw Error('ZIP contains no ratings.csv or watched.csv.')
    return sheets.sort((a, b) => Number(a.watched) - Number(b.watched))
  } finally {
    await reader.close()
  }
}
export const csvSource: RatingImportSource = {
  async read(file) {
    if (file.size > limits.input) throw Error('Maximum file size is 25 MB.')
    if (/\.zip$/i.test(file.name)) return readSheets(await unzip(file))
    if (!/\.csv$/i.test(file.name)) throw Error('Choose a ZIP or CSV file.')
    return readSheets([
      {
        text: new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()),
        watched: /^watched\.csv$/i.test(file.name),
      },
    ])
  },
}
export const csvTarget: RatingExportTarget = {
  encode(rows) {
    const files: string[] = [],
      encoder = new TextEncoder(),
      top = header.join(',') + '\r\n'
    let part = top,
      bytes = top.length
    for (const f of rows) {
      checkIdentity(f)
      if (f.stars === null || !bins.includes(f.stars)) throw Error('Invalid proposed rating.')
      const risky = /^\s*[=+@-]|^[\t\r\n]/.test(f.title)
      if (risky && !f.uri && !f.tmdb && !f.imdb)
        throw Error('Spreadsheet-sensitive title needs an exact ID: ' + f.title)
      const line =
        Papa.unparse([[f.uri, f.tmdb, f.imdb, risky ? '' : f.title, f.year ?? '', f.stars]]) +
        '\r\n'
      const size = encoder.encode(line).length
      if (size + top.length > limits.output) throw Error('One row exceeds the 1 MB CSV limit.')
      if (bytes + size > limits.output) {
        files.push(part)
        part = top
        bytes = top.length
      }
      part += line
      bytes += size
    }
    if (part !== top) files.push(part)
    return files
  },
}
