import type { CSSProperties, ReactNode } from 'react'
import { cx } from '@evalune/ui'
import { useInView, usePointerPosition } from './motion'

/* Building blocks shared by the welcome page sections. */

/** Fades its content up the first time it scrolls into view. */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const [ref, shown] = useInView<HTMLDivElement>({ once: true, rootMargin: '0px 0px -8% 0px' })
  const style = { '--d': `${delay}ms` } as CSSProperties

  return (
    <div ref={ref} data-shown={shown || undefined} style={style} className={cx('lp-reveal', className)}>
      {children}
    </div>
  )
}

/** A section title in the style of an exam paper: "Exercise 2", a rule, and a note in the margin. */
export function SectionHeading({ id, exercise, note, title, body }: {
  id: string
  exercise: number
  note: string
  title: ReactNode
  body?: ReactNode
}) {
  return (
    <Reveal className="max-w-[760px]">
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[12px] uppercase tracking-[0.14em] text-muted">
        <span className="text-ink">Exercise {exercise}</span>
        <span className="hidden h-px w-16 bg-ink/20 sm:block" aria-hidden="true" />
        <span className="font-hand text-[24px] normal-case leading-none tracking-normal text-biro">{note}</span>
      </p>
      <h2 id={id} className="mt-6 text-[34px] font-semibold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[48px]">
        {title}
      </h2>
      {body && <p className="mt-5 max-w-[600px] text-[17px] leading-[1.6] text-ink-2">{body}</p>}
    </Reveal>
  )
}

/** A card with a soft light that follows the pointer. */
export function SpotlightCard({ children, className }: { children: ReactNode; className?: string }) {
  const ref = usePointerPosition<HTMLDivElement>()
  return <div ref={ref} className={cx('lp-card', className)}>{children}</div>
}

type Tone = 'jade' | 'honey' | 'oxide' | 'ocean' | 'muted'

const toneClasses: Record<Tone, string> = {
  jade: 'border-jade/30 bg-jade/10 text-jade',
  honey: 'border-honey/30 bg-honey/10 text-honey',
  oxide: 'border-oxide/30 bg-oxide/10 text-oxide',
  ocean: 'border-ocean/30 bg-ocean/10 text-ocean',
  muted: 'border-ink/10 bg-ink/[0.04] text-muted',
}

export function Pill({ tone = 'muted', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[12px] font-medium', toneClasses[tone], className)}>
      {children}
    </span>
  )
}

/** The window chrome around the small product scenes. */
export function SceneWindow({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx('overflow-hidden rounded-2xl border border-ink/10 bg-surface/90 shadow-[0_30px_80px_-30px_rgb(16_40_33/0.14)]', className)}>
      <div className="flex h-9 items-center border-b border-dashed border-ink/15 px-4">
        <span className="truncate font-mono text-[11px] uppercase tracking-[0.12em] text-muted">{title}</span>
      </div>
      {children}
    </div>
  )
}

/** Call-to-action looks for links on the welcome page. */
export const ctaPrimary = cx(
  'group inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-ever px-6 text-[15px] font-semibold text-white',
  'transition-[background-color,transform] duration-200 hover:-translate-y-px hover:bg-ever-700 active:translate-y-0',
)

export const ctaSecondary = cx(
  'inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-ink/20 bg-surface px-6 text-[15px] font-medium text-ink',
  'transition-[border-color] duration-200 hover:border-ink/50',
)
