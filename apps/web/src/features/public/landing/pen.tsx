import type { CSSProperties, ReactNode } from 'react'
import { cx } from '@evalune/ui'
import { useInView } from './motion'

/*
 * A teacher's red pen on the page: a circle, an underline and a tick drawn by hand when they come
 * into view, and words written in the teacher's handwriting. The marks are decoration: hidden from
 * screen readers.
 */

type Mark = 'circle' | 'underline'

const paths: Record<Mark, { viewBox: string; d: string; className: string }> = {
  circle: {
    viewBox: '0 0 200 80',
    d: 'M150 9C110 1 42 3 15 24 0 37 6 58 34 69c34 13 106 12 140-3 22-10 27-28 10-42C166 9 120 4 82 6 58 7 38 11 26 17',
    className: '-left-[11%] -top-[16%] h-[132%] w-[122%]',
  },
  underline: {
    viewBox: '0 0 200 20',
    d: 'M3 13c38-6 92-9 135-7 21 1 41 3 59 6',
    className: '-bottom-[0.18em] left-0 h-[0.32em] w-full',
  },
}

export function Pen({ mark, children, delay = 300, className }: { mark: Mark; children: ReactNode; delay?: number; className?: string }) {
  const [ref, shown] = useInView<HTMLSpanElement>({ once: true, rootMargin: '0px 0px -10% 0px' })
  const path = paths[mark]
  const style = { '--d': `${delay}ms` } as CSSProperties

  return (
    <span ref={ref} className={cx('relative inline-block whitespace-nowrap', className)}>
      {children}
      <svg
        aria-hidden="true"
        viewBox={path.viewBox}
        preserveAspectRatio="none"
        className={cx('pointer-events-none absolute overflow-visible', path.className)}
      >
        <path d={path.d} pathLength={1} data-shown={shown || undefined} style={style} className="lp-pen" />
      </svg>
    </span>
  )
}

export function PenTick({ className, delay = 900 }: { className?: string; delay?: number }) {
  const [ref, shown] = useInView<SVGSVGElement>({ once: true })
  const style = { '--d': `${delay}ms` } as CSSProperties

  return (
    <svg ref={ref} aria-hidden="true" viewBox="0 0 40 32" className={cx('pointer-events-none overflow-visible', className)}>
      <path d="M4 17c4 3 8 7 11 11C20 18 27 9 37 3" pathLength={1} data-shown={shown || undefined} style={style} className="lp-pen" />
    </svg>
  )
}

/** A tick that draws itself as soon as it is shown (no scroll trigger): for lists that appear on demand. */
export function DrawnTick({ className, delay = 0 }: { className?: string; delay?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 32" className={cx('pointer-events-none overflow-visible', className)}>
      <path
        d="M5 17c4 3 7 6 10 10C20 18 27 9 37 3"
        pathLength={1}
        className="lp-pen lp-pen-write"
        style={{ '--d': `${delay}ms` } as CSSProperties}
      />
    </svg>
  )
}

/** Words in the teacher's red handwriting, written from left to right when they appear. Change `key` to write again. */
export function PenWriting({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <span
      className={cx('lp-write inline-block font-hand leading-none text-oxide', className)}
      style={{ '--d': `${delay}ms` } as CSSProperties}
    >
      {children}
    </span>
  )
}

/** A student's handwriting in blue ink, as when filling in the header of an exam paper. */
export function Biro({ children, className, ...rest }: { children: ReactNode; className?: string; 'aria-hidden'?: boolean | 'true' }) {
  return <span className={cx('font-hand text-biro', className)} {...rest}>{children}</span>
}

/**
 * A number written by hand, centred in a 44 × 44 circle. It is drawn as SVG text placed by its
 * baseline: CSS centring depends on the font's line metrics, which Windows reads differently from
 * other systems. The offsets centre Caveat's ink.
 */
export function HandNumber({ value, className }: { value: number; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 44 44" className={cx('pointer-events-none absolute inset-0 h-full w-full', className)}>
      <text x={19} y={28.8} textAnchor="middle" fontSize={24} fontWeight={600} className="fill-current font-hand">
        {value}
      </text>
    </svg>
  )
}

/** The teacher's tick drawn over a whole 44 × 44 circle and its number, staying inside the circle. */
export function CircleTick({ delay = 0 }: { delay?: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 44 44" className="pointer-events-none absolute inset-0 h-full w-full">
      <path
        d="M10 22c3 3 6 5 8 9 4-8 9-14 16-19"
        pathLength={1}
        className="lp-pen lp-pen-write"
        style={{ '--d': `${delay}ms`, strokeWidth: 3.2 } as CSSProperties}
      />
    </svg>
  )
}
