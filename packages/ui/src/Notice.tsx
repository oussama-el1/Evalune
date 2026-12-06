import type { ReactNode } from 'react'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'

export type NoticeTone = 'info' | 'success' | 'warning' | 'error'

const tones: Record<NoticeTone, { box: string; icon: string; name: IconName }> = {
  info: { box: 'border-ocean/30 bg-ocean-100/60', icon: 'text-ocean', name: 'info' },
  success: { box: 'border-leaf/30 bg-leaf-100/60', icon: 'text-leaf', name: 'check' },
  warning: { box: 'border-signal/50 bg-signal-100/70', icon: 'text-signal-ink', name: 'alert' },
  error: { box: 'border-oxide/30 bg-oxide-100/60', icon: 'text-oxide', name: 'alert' },
}

/**
 * A message box: a title, optional text, optional action (prototype: Notice in src/components/ui.tsx).
 * Owner: Member 1 ("Toasts & notifications"). An error is announced at once (role="alert"); the
 * other tones politely, when the screen reader is free (role="status").
 */
export function Notice({ tone = 'info', title, children, action }: {
  tone?: NoticeTone
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  const t = tones[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('flex gap-3 rounded-lg border px-4 py-3', t.box)}>
      <Icon name={t.name} className={cx('mt-0.5', t.icon)} />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold text-ink">{title}</p>
        {children && <div className="mt-0.5 text-[14px] text-ink-2">{children}</div>}
      </div>
      {action}
    </div>
  )
}
