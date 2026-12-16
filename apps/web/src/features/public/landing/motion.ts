import { useEffect, useRef, useState } from 'react'

/* Small hooks behind the welcome page's motion. Each one does nothing when the browser lacks the API. */

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

function matches(query: string) {
  return typeof window.matchMedia === 'function' && window.matchMedia(query).matches
}

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => matches(REDUCED_MOTION))

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia(REDUCED_MOTION)
    const update = () => setReduced(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  return reduced
}

/** True while the element is on screen. With `once`, it stays true after the first time. */
export function useInView<T extends Element>({ once = false, rootMargin = '0px' } = {}) {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (once && !entry.isIntersecting) return
      setInView(entry.isIntersecting)
      if (once) observer.disconnect()
    }, { rootMargin })

    observer.observe(element)
    return () => observer.disconnect()
  }, [once, rootMargin])

  return [ref, inView] as const
}

/** Counts up every `intervalMs` while `active`. */
function useTicker(intervalMs: number, active: boolean) {
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => setTick((value) => value + 1), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs, active])

  return tick
}

/**
 * Drives a looping scene of `count` frames. The scene plays only while on screen; with reduced
 * motion it shows its last frame, which is the complete picture.
 */
export function useSceneFrames<T extends Element>(count: number, intervalMs: number) {
  const [ref, inView] = useInView<T>({ rootMargin: '80px' })
  const reduced = usePrefersReducedMotion()
  const tick = useTicker(intervalMs, inView && !reduced)
  const frame = reduced ? count - 1 : tick % count
  return { ref, frame, playing: inView && !reduced }
}

/** Writes the pointer position inside the element to the CSS variables --mx and --my. */
export function usePointerPosition<T extends HTMLElement>() {
  const ref = useRef<T>(null)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    let frame = 0

    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const box = element.getBoundingClientRect()
        element.style.setProperty('--mx', `${event.clientX - box.left}px`)
        element.style.setProperty('--my', `${event.clientY - box.top}px`)
      })
    }

    element.addEventListener('pointermove', onMove)
    return () => {
      element.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(frame)
    }
  }, [])

  return ref
}
