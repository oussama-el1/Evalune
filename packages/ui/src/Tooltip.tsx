import { useRef, useState, type ReactNode } from 'react'
import { cx } from './cx'

const bubble = 'pointer-events-none z-[95] whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[12px] text-white'

/**
 * A small label shown on hover AND on keyboard focus
 */
export function Tooltip({ label, side = 'bottom', strategy = 'css', children, className }: {
  label: ReactNode
  side?: 'bottom' | 'right'
  strategy?: 'css' | 'fixed'
  children: ReactNode
  className?: string
}) {
  const anchor = useRef<HTMLSpanElement>(null)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)

  if (strategy === 'fixed') {
    const measure = () => {
      const rect = anchor.current?.getBoundingClientRect()
      if (!rect) return
      setPosition(side === 'right'
        ? { top: rect.top + rect.height / 2, left: rect.right + 8 }
        : { top: rect.bottom + 6, left: rect.left + rect.width / 2 })
    }
    const visible = (hovered || focused) && position
    return (
      <span
        ref={anchor}
        onMouseEnter={() => { measure(); setHovered(true) }}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => { measure(); setFocused(true) }}
        onBlur={() => setFocused(false)}
        className={cx('relative inline-flex', className)}
      >
        {children}
        {visible && (
          <span
            aria-hidden="true"
            className={cx(bubble, 'fixed', side === 'right' ? '-translate-y-1/2' : '-translate-x-1/2')}
            style={{ top: position.top, left: position.left }}
          >
            {label}
          </span>
        )}
      </span>
    )
  }

  return (
    <span className={cx('group relative inline-flex', className)}>
      {children}
      <span
        aria-hidden="true"
        className={cx(
          bubble,
          'absolute opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100',
          side === 'bottom' ? 'left-1/2 top-full mt-1.5 -translate-x-1/2' : 'left-full top-1/2 ml-2 -translate-y-1/2',
        )}
      >
        {label}
      </span>
    </span>
  )
}
