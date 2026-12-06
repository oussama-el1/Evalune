import { cx } from './cx'

const tones = { brand: 'bg-ever', warning: 'bg-signal', error: 'bg-oxide' } as const

/**
 * A horizontal progress bar.
 */
export function Progress({ value, max = 100, label, tone = 'brand', className }: {
  value: number
  max?: number
  label: string
  tone?: keyof typeof tones
  className?: string
}) {
  const percent = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cx('h-1.5 w-full overflow-hidden rounded-full border border-line/60 bg-canvas', className)}
    >
      <div className={cx('h-full rounded-full transition-[width] duration-300 ease-out', tones[tone])} style={{ width: `${percent}%` }} />
    </div>
  )
}
