import type { Identity } from '../domain/types'
import { SearchTmdb } from './Metadata'
export default function IdentityForm({
  entry,
  setEntry,
}: {
  entry: Identity
  setEntry: (film: Identity) => void
}) {
  return (
    <>
      <label>
        Film title
        <input
          value={entry.title}
          onChange={(e) => {
            setEntry({ ...entry, title: e.target.value })
          }}
        />
      </label>
      <label>
        Release year
        <input
          type="number"
          value={entry.year ?? ''}
          onChange={(e) => {
            const value = e.target.value ? Number(e.target.value) : null
            setEntry({ ...entry, year: value })
          }}
        />
      </label>
      <SearchTmdb
        title={entry.title}
        year={entry.year}
        onPick={(f) => {
          const selected = { title: f.title, year: f.year, tmdb: f.tmdb, uri: '', imdb: '' }
          setEntry(selected)
        }}
      />
      <details>
        <summary>Film identifiers</summary>
        {(['uri', 'tmdb', 'imdb'] as const).map((k) => (
          <label key={k}>
            {{ uri: 'Letterboxd film URI', tmdb: 'TMDB ID', imdb: 'IMDb ID' }[k]}
            <input
              value={entry[k]}
              onChange={(e) => setEntry({ ...entry, [k]: e.target.value.trim() })}
            />
          </label>
        ))}
      </details>
    </>
  )
}
