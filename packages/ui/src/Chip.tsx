import type { ReactNode } from 'react'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'

export type ChipTone = 'neutral' | 'info' | 'success' | 'warning' | 'error' | 'brand'

const tones: Record<ChipTone, string> = {
  neutral: 'text-ink-2 bg-canvas border-line-strong',
  info: 'text-ocean bg-ocean-100 border-ocean/25',
  success: 'text-leaf bg-leaf-100 border-leaf/25',
  warning: 'text-signal-ink bg-signal-100 border-signal/40',
  error: 'text-oxide bg-oxide-100 border-oxide/25',
  brand: 'text-ever bg-ever-100 border-ever/25',
}

/** A small status label. Always text (plus an optional icon): color alone never carries the meaning. */
export function Chip({ tone = 'neutral', icon, children }: { tone?: ChipTone; icon?: IconName; children: ReactNode }) {
  return (
    <span className={cx('inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-md border px-2 text-[12px] font-medium', tones[tone])}>
      {icon && <Icon name={icon} size={13} />}
      {children}
    </span>
  )
}
