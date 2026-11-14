import type { ReactNode } from 'react'
import { cx } from './cx'

/**
 * A small label shown on hover AND on keyboard focus
 */
export function Tooltip({ label, side = 'bottom', children, className }: {
  label: ReactNode
  side?: 'bottom' | 'right'
  children: ReactNode
  className?: string
}) {
  return (
    <span className={cx('group relative inline-flex', className)}>
      {children}
      <span
        aria-hidden="true"
        className={cx(
          'pointer-events-none absolute z-50 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[12px] text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100',
          side === 'bottom' ? 'left-1/2 top-full mt-1.5 -translate-x-1/2' : 'left-full top-1/2 ml-2 -translate-y-1/2',
        )}
      >
        {label}
      </span>
    </span>
  )
}
