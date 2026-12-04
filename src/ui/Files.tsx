import { RemovalChecklist } from './Removals'
import { useState } from 'react'
import { Download, Upload, Archive, FileUp } from 'lucide-react'
import { csvSource, csvTarget } from '../adapters/csv'
import { backup, restore } from '../adapters/backup'
import { changed, editFilm, importLibrary, titleOf } from '../application/library'
import type { ImportPreview } from '../application/providers'
import type { Library } from '../domain/types'
import { bounded, elo, stars } from '../domain/elo'
import {
  download,
  Empty,
  errorText,
  fmt,
  Heading,
  signed,
  StarSelect,
  type PageProps,
} from './shared'
export const saveBackup = (s: Library) =>
  download(
    'letterboxed-' + new Date().toISOString().slice(0, 10) + '.backup.json',
    backup(s),
    'application/json',
  )
export default function Files({ s, change, busy, report }: PageProps) {
  const [preview, setPreview] = useState<ImportPreview | null>(null),
    [saved, setSaved] = useState<Library | null>(null),
    [reading, setReading] = useState(false)
  const [off, setOff] = useState<Set<string>>(new Set()),
    [query, setQuery] = useState(''),
    [sort, setSort] = useState('Title')
  const [keepRemovals, setKeepRemovals] = useState(true)
  const removedCount = s.films.filter((f) => f.removed).length
  const [parts, setParts] = useState<string[]>([])
  const rows = s.films.filter(changed),
    selected = rows.filter((f) => !off.has(f.id))
  const shown = rows
    .filter((f) => titleOf(f).toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) =>
      sort === 'Title'
        ? titleOf(a).localeCompare(titleOf(b))
        : stars(b.elo!) - (b.baseline ?? 0) - (stars(a.elo!) - (a.baseline ?? 0)),
    )
  async function file(f: File | undefined, isBackup = false) {
    if (!f) return
    setPreview(null)
    setSaved(null)
    setKeepRemovals(true)
    setReading(true)
    try {
      if (isBackup) {
        if (f.size > 100_000_000) throw Error('Backup exceeds 100 MB.')
        setSaved(restore(await f.text()))
      } else setPreview(await csvSource.read(f))
    } catch (e) {
      report(errorText(e))
    } finally {
      setReading(false)
    }
  }
  const reset = () => {
    setParts([])
    setOff(new Set())
  }
  return (
    <>
      <Heading title="Import / Export">
        Bring in your collection, review rating changes and save your progress.
      </Heading>
      <section className="panel">
        <h2>
          <FileUp /> Import a collection
        </h2>
        <p>
          Choose a Letterboxd export ZIP, ratings CSV or watched CSV. Keep the original export as a
          backup.
        </p>
        <label className="file-button">
          <Upload size={16} />
          {reading ? 'Reading file…' : 'Choose ZIP or CSV'}
          <input
            aria-label="Choose ZIP or CSV"
            type="file"
            accept=".zip,.csv"
            disabled={reading || busy}
            onChange={(e) => {
              void file(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
        <small className="block">25 MB input · 100 MB expanded · 50,000 rows</small>
        {preview && (
          <div className="review">
            <h3>Import preview</h3>
            <p>
              {preview.rows.length} valid · {preview.rows.filter((r) => r.stars !== null).length}{' '}
              rated · {preview.rows.filter((r) => r.stars === null).length} unrated ·{' '}
              {preview.skipped} skipped · {preview.conflicts} conflicts · {preview.duplicates}{' '}
              duplicates
            </p>
            {preview.issues.length > 0 && (
              <details>
                <summary>Row issues</summary>
                {preview.issues.map((v, i) => (
                  <p key={i}>{v}</p>
                ))}
              </details>
            )}
            <p>
              {preview.watchedOnly
                ? 'Watched-only enrichment keeps your existing ratings.'
                : 'Confirming replaces your library, baseline, comparison history, locks and draft.'}{' '}
              {rows.length} pending rating changes.
            </p>
            {!preview.watchedOnly && removedCount > 0 && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={keepRemovals}
                  onChange={(e) => setKeepRemovals(e.target.checked)}
                />
                Keep {removedCount} locally removed films and checklist progress. Clearing this
                replaces the checklist.
              </label>
            )}
            {!preview.watchedOnly && s.settings.bounds && (
              <p>
                Your enabled bounds of {s.settings.bounds.join('–')} ★ will clip{' '}
                {
                  preview.rows.filter(
                    (f) =>
                      f.stars !== null && bounded(elo(f.stars), s.settings.bounds) !== elo(f.stars),
                  ).length
                }{' '}
                imported scores. Original stars are preserved.
              </p>
            )}
            <button onClick={() => saveBackup(s)}>Save backup first</button>{' '}
            <button
              className="primary"
              disabled={busy || !!preview.conflicts || !preview.rows.length}
              onClick={async () => {
                if (await change((st) => importLibrary(st, preview, keepRemovals))) {
                  setPreview(null)
                  reset()
                  report('Collection imported.')
                }
              }}
            >
              {preview.watchedOnly ? 'Add watched films' : 'Confirm ratings import'}
            </button>
          </div>
        )}
      </section>
      <section className="panel">
        <h2>
          <Download /> Review changed ratings <span className="count">{rows.length}</span>
        </h2>
        {!rows.length ? (
          <Empty title="No rating changes to export">
            <p>Films appear here when their projected half-star rating changes.</p>
          </Empty>
        ) : (
          <>
            <p>
              Check title/year matches carefully. Exact identifiers take priority. Downloads leave
              your imported baseline intact.
            </p>
            <div className="toolbar">
              <input
                aria-label="Filter changes"
                placeholder="Filter changes…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <select
                aria-label="Sort changes"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option>Title</option>
                <option>Largest change</option>
              </select>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {['Export', 'Film / identity', 'Original', 'Proposed', 'Change', 'Lock'].map(
                      (x) => (
                        <th key={x}>{x}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((f) => (
                    <tr key={f.id}>
                      <td>
                        <input
                          aria-label={'Export ' + titleOf(f)}
                          type="checkbox"
                          checked={!off.has(f.id)}
                          onChange={() => {
                            setParts([])
                            const n = new Set(off)
                            if (n.has(f.id)) n.delete(f.id)
                            else n.add(f.id)
                            setOff(n)
                          }}
                        />
                      </td>
                      <td>
                        <b>
                          {titleOf(f)} {f.year}
                        </b>
                        <small className="block">
                          {f.uri ? (
                            <a href={f.uri} target="_blank" rel="noreferrer">
                              {f.uri}
                            </a>
                          ) : f.tmdb ? (
                            'TMDB ' + f.tmdb
                          ) : (
                            f.imdb || 'Review title/year match'
                          )}
                        </small>
                      </td>
                      <td>{fmt(f.baseline)}</td>
                      <td>
                        <StarSelect
                          label={'Proposed rating for ' + titleOf(f)}
                          value={stars(f.elo!)}
                          disabled={busy || f.locked}
                          onChange={(n) => {
                            setParts([])
                            void change((st) =>
                              editFilm(st, f.id, { elo: elo(n) }, 'manual rating'),
                            )
                          }}
                        />
                      </td>
                      <td>{f.baseline === null ? 'New' : signed(stars(f.elo!) - f.baseline)}</td>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={'Lock ' + titleOf(f)}
                          checked={f.locked}
                          onChange={() =>
                            void change((st) =>
                              editFilm(st, f.id, { locked: !f.locked }, 'lock change'),
                            )
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              className="primary"
              disabled={!selected.length || busy}
              onClick={() => {
                try {
                  const chunks = csvTarget.encode(
                    selected.map((f) => ({ ...f, stars: stars(f.elo!) })),
                  )
                  setParts(chunks.length > 1 ? chunks : [])
                  if (chunks.length === 1)
                    download('changed-ratings.csv', chunks[0], 'text/csv;charset=utf-8')
                } catch (e) {
                  report(errorText(e))
                }
              }}
            >
              <Download size={16} />
              Export {selected.length} selected
            </button>
            {parts.map((p, i) => (
              <button
                key={i}
                onClick={() => download('ratings-' + (i + 1) + '.csv', p, 'text/csv;charset=utf-8')}
              >
                Download part {i + 1}
              </button>
            ))}
          </>
        )}
        <details>
          <summary>Safe Letterboxd pilot</summary>
          <p>
            Keep your original export. Select 2–3 already-rated films, save their ratings and
            diary/review details, then download just those rows. Inspect matches at{' '}
            <a href="https://letterboxd.com/import/" target="_blank" rel="noreferrer">
              Letterboxd Import ↗
            </a>
            . Import marks films watched and has no undo. Avoid diary creation. Verify default
            ratings changed and diary/reviews stayed intact. Restore the old ratings and verify.
            Rating-only overwrite still needs owner verification. Use the film links for manual
            updates if needed.
          </p>
        </details>
      </section>
      <RemovalChecklist s={s} change={change} busy={busy} />
      <section className="panel">
        <h2>
          <Archive /> Library backup
        </h2>
        <p>
          Browser storage can be cleared. Save a versioned backup to keep exact ratings, history,
          settings and undo.
        </p>
        <div className="toolbar">
          <button onClick={() => saveBackup(s)}>
            <Download size={16} />
            Download backup
          </button>
          <label className="file-button">
            Choose backup
            <input
              type="file"
              aria-label="Choose backup"
              accept=".json"
              disabled={reading || busy}
              onChange={(e) => {
                void file(e.target.files?.[0], true)
                e.target.value = ''
              }}
            />
          </label>
        </div>
        {saved && (
          <div className="review">
            <p>
              Replace this library with {saved.films.length} backed-up films and{' '}
              {saved.votes.length} comparisons? Download a backup above to keep current work.
            </p>
            <button
              disabled={busy}
              onClick={async () => {
                if (await change(() => saved)) {
                  setSaved(null)
                  reset()
                  report('Backup restored.')
                }
              }}
            >
              Confirm backup restore
            </button>
          </div>
        )}
      </section>
    </>
  )
}
