import { useRef, type KeyboardEvent } from 'react'
import { cx } from './cx'

export interface SegmentedOption<T extends string> {
  value: T
  label: string
}

/**
 * A row of mutually exclusive choices, e.g. the notification tabs All / Unread / Alerts / Updates
 */
export function Segmented<T extends string>({ options, value, onChange, label, className }: {
  options: readonly SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  label: string
  className?: string
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([])

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const selected = options.findIndex((option) => option.value === value)
    const current = selected === -1 ? 0 : selected
    const last = options.length - 1
    const next = {
      ArrowRight: current === last ? 0 : current + 1,
      ArrowDown: current === last ? 0 : current + 1,
      ArrowLeft: current === 0 ? last : current - 1,
      ArrowUp: current === 0 ? last : current - 1,
      Home: 0,
      End: last,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    onChange(options[next]!.value)
    buttons.current[next]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx('inline-flex rounded-lg border border-line-strong bg-canvas p-0.5', className)}
    >
      {options.map((option, index) => {
        const checked = option.value === value
        return (
          <button
            key={option.value}
            ref={(element) => { buttons.current[index] = element }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={cx(
              'h-8 rounded-md px-3 text-meta font-medium transition-colors duration-150',
              checked ? 'bg-surface text-ink shadow-[0_0_0_1px_var(--line)]' : 'text-muted hover:text-ink',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
