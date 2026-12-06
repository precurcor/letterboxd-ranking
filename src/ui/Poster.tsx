import { useEffect, useRef, useState } from 'react'
import { publicPoster } from '../adapters/public-posters'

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
  const src = usePreferred ? preferred : fallback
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
