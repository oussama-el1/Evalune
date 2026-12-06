import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cx } from '@evalune/ui'

interface Edges {
  top: boolean
  bottom: boolean
}

function readEdges(element: HTMLElement): Edges {
  const top = element.scrollTop > 1
  const bottom = element.scrollTop + element.clientHeight < element.scrollHeight - 1
  return { top, bottom }
}

/** A scroll area without a visible scrollbar; a soft fade shows when there is more above or below. */
export function ScrollFade({ className, children }: { className?: string; children: ReactNode }) {
  const area = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState<Edges>({ top: false, bottom: false })

  function update() {
    const element = area.current
    if (!element) return
    const next = readEdges(element)
    setEdges((current) => (current.top === next.top && current.bottom === next.bottom ? current : next))
  }

  // Content can change (a filter, a reload), so check the edges after every render.
  useEffect(update)

  useEffect(() => {
    const element = area.current
    if (!element) return
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <div className={cx('relative flex min-h-0 flex-col', className)}>
      <div ref={area} onScroll={update} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
      <Fade side="top" visible={edges.top} />
      <Fade side="bottom" visible={edges.bottom} />
    </div>
  )
}

function Fade({ side, visible }: { side: 'top' | 'bottom'; visible: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cx(
        'pointer-events-none absolute inset-x-0 h-8 from-surface to-transparent transition-opacity duration-150',
        side === 'top' ? 'top-0 bg-linear-to-b' : 'bottom-0 rounded-b-[10px] bg-linear-to-t',
        visible ? 'opacity-100' : 'opacity-0',
      )}
    />
  )
}
