import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  ChartNoAxesColumn,
  ChevronRight,
  Clapperboard,
  Database,
  Film,
  FolderInput,
  LayoutDashboard,
  LibraryBig,
  Menu,
  Settings2,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { read, write, type Stored } from '../adapters/storage'
import { MetadataContext } from './Metadata'
import Dashboard from './Dashboard'
import { lazy, Suspense } from 'react'
const Files = lazy(() => import('./Files'))
import Statistics from './Statistics'
import Normalise from './Normalise'
import Compare from './Compare'
import LibraryPage from './Library'
import SettingsPage from './Settings'
import Rate from './Rate'
import { APP_NAME, errorText, type Change } from './shared'
const pages = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'compare', label: 'Compare films', icon: ArrowLeftRight },
  { id: 'rate', label: 'Rate a movie', icon: Clapperboard },
  { id: 'library', label: 'Library', icon: LibraryBig },
  { id: 'statistics', label: 'Statistics', icon: ChartNoAxesColumn },
  { id: 'normalisation', label: 'Normalisation', icon: SlidersHorizontal },
  { id: 'files', label: 'Import / Export', icon: FolderInput },
  { id: 'settings', label: 'Settings', icon: Settings2 },
]
const current = () => pages.find((p) => p.id === location.hash.slice(1)) ?? pages[0]
export default function App() {
  const [page, setPage] = useState(current),
    [open, setOpen] = useState(false),
    [saved, setSaved] = useState<Stored | null>(null),
    [msg, report] = useState(''),
    [busy, setBusy] = useState(false)
  const ref = useRef<Stored | null>(null),
    writing = useRef<Promise<void> | null>(null)
  useEffect(() => {
    const route = () => {
      setPage(current())
      setOpen(false)
      report('')
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', route)
    return () => window.removeEventListener('hashchange', route)
  }, [])
  useEffect(() => {
    document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true })
    document.title = page.label + ' · ' + APP_NAME
  }, [page])
  useEffect(() => {
    read()
      .then((data) => {
        ref.current = data
        setSaved(data)
      })
      .catch((e) => report('Cannot open browser storage. ' + errorText(e)))
  }, [])
  const change = useCallback<Change>(async (fn, queue = false) => {
    while (queue && writing.current) await writing.current
    if (!ref.current || writing.current) return false
    let release!: () => void
    writing.current = new Promise<void>((resolve) => {
      release = resolve
    })
    setBusy(true)
    try {
      const next = fn(ref.current.library)
      if (next !== ref.current.library) {
        const data = await write(ref.current.revision, next)
        ref.current = data
        setSaved(data)
      }
      return true
    } catch (e) {
      report(errorText(e))
      return false
    } finally {
      writing.current = null
      release()
      setBusy(false)
    }
  }, [])
  const s = saved?.library,
    props = s ? { s, change, busy, report } : null
  const nav = (i: number) => (
    <a
      href={'#' + pages[i].id}
      key={pages[i].id}
      className={page.id === pages[i].id ? 'active' : ''}
      aria-current={page.id === pages[i].id ? 'page' : undefined}
    >
      {(() => {
        const Icon = pages[i].icon
        return <Icon size={17} />
      })()}
      {pages[i].label}
    </a>
  )
  return (
    <div className="shell">
      <aside className={'sidebar ' + (open ? 'expanded' : '')}>
        <a className="brand" href="#dashboard">
          <img src="./mark.svg" alt="" />
          <span>
            {APP_NAME.split(' ')[0]} <em>{APP_NAME.split(' ').slice(1).join(' ')}</em>
          </span>
        </a>
        <nav>
          <div className="nav-group">Workspace</div>
          {[0, 1, 2, 3].map(nav)}
          <div className="nav-group">Collection tools</div>
          {[4, 5, 6, 7].map(nav)}
        </nav>
        <div className="side-footer">
          <Film size={18} />
          <span>
            Unofficial companion<small>Independent · Non-commercial</small>
          </span>
        </div>
      </aside>
      <div className="main">
        <div className="topbar">
          <button className="menu" aria-label="Toggle navigation" onClick={() => setOpen(!open)}>
            <Menu size={18} />
          </button>
          <Film size={15} />
          <span>Workspace</span>
          <ChevronRight size={13} />
          <b>{page.label}</b>
          <span className="local">
            <i />
            Local workspace
          </span>
        </div>
        <main tabIndex={-1}>
          {msg && (
            <div role="status" className="notice">
              {msg}
              <button aria-label="Dismiss message" onClick={() => report('')}>
                <X size={15} />
              </button>
            </div>
          )}
          <MetadataContext.Provider value={{ change, busy }}>
            <Suspense fallback={<p>Opening page…</p>}>
              {!s || !props ? (
                <section className="panel">
                  <Database />{' '}
                  {msg
                    ? 'Browser storage unavailable. Reload after resolving the storage issue.'
                    : 'Opening local library…'}
                </section>
              ) : page.id === 'dashboard' ? (
                <Dashboard s={s} />
              ) : page.id === 'files' ? (
                <Files {...props} />
              ) : page.id === 'compare' ? (
                <Compare {...props} />
              ) : page.id === 'rate' ? (
                <Rate {...props} />
              ) : page.id === 'library' ? (
                <LibraryPage {...props} />
              ) : page.id === 'settings' ? (
                <SettingsPage {...props} />
              ) : page.id === 'statistics' ? (
                <Statistics {...props} />
              ) : (
                <Normalise {...props} />
              )}
            </Suspense>
          </MetadataContext.Provider>
        </main>
      </div>
    </div>
  )
}
