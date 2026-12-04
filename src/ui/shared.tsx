import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  Film as FilmIcon,
  Info,
  Undo2,
  ArrowLeft,
  ArrowRight,
  Equal,
  SkipForward,
} from 'lucide-react'
import { posterFor } from '../application/posters'
import { MetadataTools, PosterCorrection } from './Metadata'
import { stars, slider, bins } from '../domain/elo'
import type { Film, Library, Outcome, Settings } from '../domain/types'
import { titleOf, undo } from '../application/library'
export const APP_NAME = 'Letterboxed Tinder'
export const fmt = (n: number | null) => (n === null ? '—' : n.toFixed(1))
export const signed = (n: number) => (n > 0 ? '+' : '') + n.toFixed(1)
export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
export type Change = (fn: (s: Library) => Library, queue?: boolean) => Promise<boolean>
export interface PageProps {
  s: Library
  change: Change
  busy: boolean
  report: (s: string) => void
}
export function Heading({
  title,
  children,
  action,
}: {
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <header className="heading">
      <div>
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
      {action}
    </header>
  )
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <FilmIcon size={28} />
      <h3>{title}</h3>
      {children}
    </div>
  )
}
export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type })),
    a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export function StarSelect({
  label,
  value,
  onChange,
  blank = false,
  disabled = false,
}: {
  label: string
  value: number | null
  onChange: (n: number) => void
  blank?: boolean
  disabled?: boolean
}) {
  return (
    <select
      aria-label={label}
      disabled={disabled}
      value={value ?? ''}
      onChange={(e) => onChange(Number(e.target.value))}
    >
      {blank && (
        <option value="" disabled>
          Unrated
        </option>
      )}
      {bins.map((n) => (
        <option key={n} value={n}>
          {fmt(n)} ★
        </option>
      ))}
    </select>
  )
}
export function UndoButton({ s, change, busy }: PageProps) {
  return (
    <button disabled={busy || !s.undo.length} onClick={() => void change(undo)}>
      <Undo2 size={15} />
      Undo {s.undo.at(-1)?.label ?? ''}
    </button>
  )
}
export function FilmCard({
  film,
  side,
  settings,
  choose,
  onMetadata,
  transient = false,
  onRemove,
}: {
  onRemove?: () => void
  transient?: boolean
  onMetadata?: (m: NonNullable<Film['metadata']>, confirmed: boolean) => void
  film: Film
  side: string
  settings: Settings
  choose?: () => void
}) {
  const [info, setInfo] = useState(false)
  const [temporary, setTemporary] = useState<Film['metadata']>(null)
  const m = film.metadata ?? temporary
  const artwork = posterFor(film) || m?.poster
  return (
    <article className="film-card">
      <div className="poster">
        <div className="poster-fallback" aria-hidden="true">
          <FilmIcon size={34} />
          <span>{titleOf(film)}</span>
        </div>
        {artwork ? (
          <img
            key={artwork}
            src={artwork}
            alt=""
            loading="lazy"
            onError={(e) => {
              e.currentTarget.hidden = true
            }}
          />
        ) : null}
        {choose && (
          <button
            className="poster-choice"
            aria-label={'Prefer ' + titleOf(film)}
            onClick={(e) => {
              if (e.detail < 2) choose()
            }}
          />
        )}
        <span className="side-label">{side}</span>
        <button
          className="info"
          aria-label={'Details for ' + titleOf(film)}
          aria-expanded={info}
          onClick={() => setInfo(!info)}
        >
          <Info size={16} />
        </button>
        <aside className={'details ' + (info ? 'open' : '')}>
          <b>{titleOf(film)}</b>
          <p>
            {film.year ?? 'Year unknown'}
            {m?.runtime ? ' · ' + m.runtime + ' min' : ''}
          </p>
          {m ? (
            <>
              <p>{m.directors.map((c) => c.name).join(', ')}</p>
              <p>{m.genres.map((c) => c.name).join(' · ')}</p>
              <p>
                {m.cast
                  .slice(0, 5)
                  .map((c) => c.name)
                  .join(', ')}
              </p>
              <p>{m.synopsis}</p>
            </>
          ) : (
            <p>No cached metadata.</p>
          )}
          {film.uri && (
            <a href={film.uri} target="_blank" rel="noreferrer">
              View on Letterboxd ↗
            </a>
          )}
        </aside>
      </div>
      <h3>{titleOf(film)}</h3>
      <p>
        {film.year ?? 'Year unknown'}
        {film.locked ? ' · Locked anchor' : ''}
      </p>
      {settings.showFilmRemoval && onRemove && (
        <button
          type="button"
          className="remove-film"
          disabled={film.locked}
          title={
            film.locked
              ? 'Unlock in Library first'
              : 'Remove locally and add to the Letterboxd checklist'
          }
          aria-label={'Remove ' + titleOf(film) + ' from ratings'}
          onClick={onRemove}
        >
          Remove from ratings
        </button>
      )}
      {settings.original && <small>Original {fmt(film.baseline)} ★ </small>}
      {settings.current && (
        <small>Current {film.elo === null ? '—' : fmt(stars(film.elo))} ★ </small>
      )}
      {settings.scores && <small>Elo {fmt(film.elo)}</small>}
      <MetadataTools
        film={{ ...film, metadata: m }}
        immediate
        onFound={onMetadata ?? (transient ? setTemporary : undefined)}
      />
      {!transient && <PosterCorrection film={film} />}
    </article>
  )
}
export function Decisions({
  settings,
  act,
  skip,
  undo,
  busy,
  renderPreview,
}: {
  settings: Settings
  act: (o: Outcome) => void
  skip: () => void
  undo?: () => void
  busy: boolean
  renderPreview?: (o: Outcome) => ReactNode
}) {
  const [x, setX] = useState(0),
    [focus, setFocus] = useState<number | null>(null)
  const latest = useRef({ settings, act, skip, undo, busy, x })
  latest.current = { settings, act, skip, undo, busy, x }
  const range = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    function key(e: KeyboardEvent) {
      const { settings, act, skip, undo, busy, x } = latest.current,
        target = e.target as HTMLElement
      if (
        busy ||
        e.repeat ||
        e.defaultPrevented ||
        e.altKey ||
        document.querySelector('dialog[open]')
      )
        return
      if (target === range.current && e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        act(slider(x))
        return
      }
      if (target.closest('input,select,textarea,button,a,summary,dialog,[contenteditable=true]'))
        return
      const k = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && k !== 'z') return
      if (k === 'u' || ((e.ctrlKey || e.metaKey) && k === 'z' && !e.shiftKey)) undo?.()
      else if (e.ctrlKey || e.metaKey) return
      else if (k === 's') skip()
      else if (settings.mode === 'Slider') {
        if (k === 'enter') act(slider(x))
        else return
      } else if (k === 'arrowdown' || k === 'e') act(slider(0))
      else if (k === 'arrowleft' || k === 'arrowright')
        act(
          slider(
            (k === 'arrowleft' ? -1 : 1) *
              (e.shiftKey && settings.mode === 'Five buttons' ? 1 : 0.5),
          ),
        )
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const values = settings.mode === 'Five buttons' ? [-1, -0.5, 0, 0.5, 1] : [-0.5, 0, 0.5]
  return (
    <div className="decisions">
      <div className="decision-row">
        {settings.mode === 'Slider' ? (
          <>
            <label>
              Preference{' '}
              <input
                ref={range}
                type="range"
                min="-1"
                max="1"
                step=".05"
                value={x}
                onChange={(e) => setX(Number(e.target.value))}
              />
            </label>
            <span>{x === 0 ? 'Equal' : (x < 0 ? 'Left ' : 'Right ') + Math.abs(x).toFixed(2)}</span>
            <button
              className="primary"
              disabled={busy}
              onClick={(e) => {
                if (e.detail < 2) act(slider(x))
              }}
            >
              Confirm preference
            </button>
          </>
        ) : (
          values.map((v) => (
            <button
              disabled={busy}
              key={v}
              onMouseEnter={() => setFocus(v)}
              onMouseLeave={() => setFocus(null)}
              onFocus={() => setFocus(v)}
              onBlur={() => setFocus(null)}
              onClick={(e) => {
                if (e.detail < 2) act(slider(v))
              }}
            >
              {v < 0 ? (
                <ArrowLeft size={16} />
              ) : v > 0 ? (
                <ArrowRight size={16} />
              ) : (
                <Equal size={16} />
              )}
              {v === 0
                ? 'Equal'
                : (Math.abs(v) === 1 ? 'Strongly prefer ' : 'Prefer ') + (v < 0 ? 'left' : 'right')}
            </button>
          ))
        )}
        <button onClick={skip} disabled={busy}>
          <SkipForward size={15} />
          Skip
        </button>
      </div>
      {settings.preview && renderPreview && (settings.mode === 'Slider' || focus !== null) && (
        <p>{renderPreview(slider(settings.mode === 'Slider' ? x : focus!))}</p>
      )}
      <small>
        {settings.mode === 'Slider'
          ? 'Use the slider arrows to adjust · Enter confirms. A soft preference can reduce a favourite’s score.'
          : '← / → prefer · E or ↓ equal' +
            (settings.mode === 'Five buttons' ? ' · Shift + arrow strongly prefer' : '')}{' '}
        · S skip{undo ? ' · U undo' : ''}
      </small>
    </div>
  )
}
