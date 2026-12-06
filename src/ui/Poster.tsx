import { useEffect, useRef, useState } from 'react'
import { publicPoster } from '../adapters/public-posters'

// Keep a bounded set of downloaded, decoded images alive between matchups.
const warmed = new Map<string, HTMLImageElement>()
const keyFor = (title: string, year: number | null, preferred: string) =>
  JSON.stringify([title, year, preferred])
export async function warmPoster(title: string, year: number | null, preferred: string) {
  const key = keyFor(title, year, preferred)
  const url = preferred || (await publicPoster(title, year))
  if (!url || warmed.has(key)) return
  const img = new Image()
  img.referrerPolicy = 'no-referrer'
  warmed.set(key, img)
  if (warmed.size > 16) warmed.delete(warmed.keys().next().value!)
  img.src = url
  try {
    await img.decode()
  } catch {
    if (warmed.get(key) === img) warmed.delete(key)
  }
}

export default function Poster({
  title,
  year,
  preferred,
}: {
  title: string
  year: number | null
  preferred?: string
}) {
  const marker = useRef<HTMLSpanElement>(null)
  const [failed, setFailed] = useState<string[]>([]),
    [fallback, setFallback] = useState('')
  const usePreferred = !!preferred && !failed.includes(preferred)
  useEffect(() => {
    const host = marker.current
    if (usePreferred || !host) return
    let live = true
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      observer.disconnect()
      void publicPoster(title, year).then((url) => {
        if (live) setFallback(url)
      })
    })
    observer.observe(host)
    return () => {
      live = false
      observer.disconnect()
    }
  }, [title, year, usePreferred])
  const src = usePreferred ? preferred : fallback || warmed.get(keyFor(title, year, ''))?.src
  return (
    <>
      <span
        ref={marker}
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      />
      {src && !failed.includes(src) && (
        <img
          src={src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed((previous) => [...previous, src])}
        />
      )}
    </>
  )
}
