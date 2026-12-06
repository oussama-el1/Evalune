import { useId, type ReactNode } from 'react'
import { cx } from './cx'

/**
 * A white card with an optional titled header. It's a <section> named
 * by its title (aria-labelledby), so screen readers can jump between panels like between headings.
 */
export function Panel({ title, sub, actions, padded = true, className, bodyClassName, children }: {
  title?: string
  sub?: string
  actions?: ReactNode
  padded?: boolean
  className?: string
  bodyClassName?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={title ? id : undefined} className={cx('rounded-[10px] border border-line bg-surface', className)}>
      {title && (
        <div className="flex min-h-14 items-center justify-between gap-3 border-b border-line px-5 py-2">
          <div>
            <h2 id={id} className="text-card font-semibold text-ink">{title}</h2>
            {sub && <p className="text-meta text-muted">{sub}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className={cx(padded && 'p-5', bodyClassName)}>{children}</div>
    </section>
  )
}
