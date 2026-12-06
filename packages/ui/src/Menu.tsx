import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from './cx'
import { Icon, type IconName } from './Icon'

export interface MenuItem {
  label: string
  icon?: IconName
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
}

export interface MenuTriggerProps {
  ref: (element: HTMLButtonElement | null) => void
  'aria-haspopup': 'menu'
  'aria-expanded': boolean
  'aria-controls': string
  onClick: () => void
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
}

export function Menu({ trigger, items, align = 'right', label }: {
  trigger: (props: MenuTriggerProps) => ReactNode
  items: MenuItem[]
  align?: 'left' | 'right'
  label: string
}) {
  const [open, setOpen] = useState(false)
  const [focusIndex, setFocusIndex] = useState(0)
  const menuId = useId()
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement | null>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const enabled = items.map((item, index) => (item.disabled ? -1 : index)).filter((index) => index >= 0)

  // Move real focus to the active item whenever it changes while open.
  useEffect(() => {
    if (open) itemRefs.current[focusIndex]?.focus()
  }, [open, focusIndex])

  // A mousedown anywhere outside closes the menu.
  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [open])

  function openAt(position: 'first' | 'last') {
    if (enabled.length === 0) return
    setFocusIndex(position === 'first' ? enabled[0]! : enabled[enabled.length - 1]!)
    setOpen(true)
  }

  function close(returnFocus: boolean) {
    setOpen(false)
    if (returnFocus) button.current?.focus()
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openAt('first')
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      openAt('last')
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const position = enabled.indexOf(focusIndex)
    const move = (to: number) => {
      event.preventDefault()
      setFocusIndex(enabled[(to + enabled.length) % enabled.length]!)
    }
    if (event.key === 'ArrowDown') move(position + 1)
    else if (event.key === 'ArrowUp') move(position - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(enabled.length - 1)
    else if (event.key === 'Escape') {
      event.preventDefault()
      close(true)
    } else if (event.key === 'Tab') close(false) // let Tab move on normally
  }

  function select(item: MenuItem) {
    close(true)
    item.onSelect()
  }

  return (
    <div ref={root} className="relative inline-flex">
      {trigger({
        ref: (element) => { button.current = element },
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        'aria-controls': menuId,
        onClick: () => (open ? close(false) : openAt('first')),
        onKeyDown: onTriggerKeyDown,
      })}
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          className={cx(
            'absolute top-full z-50 mt-1 min-w-48 rounded-lg border border-line bg-surface py-1 shadow-[0_12px_32px_-12px_rgba(23,27,26,.28)] animate-pop-in',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {items.map((item, index) => (
            <button
              key={item.label}
              ref={(element) => { itemRefs.current[index] = element }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={item.disabled}
              onClick={() => select(item)}
              className={cx(
                'flex h-9 w-full items-center gap-2.5 px-3 text-left text-[14px] hover:bg-canvas focus:bg-canvas focus:outline-none disabled:opacity-40',
                item.danger ? 'text-oxide' : 'text-ink',
              )}
            >
              {item.icon && <Icon name={item.icon} size={16} />}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
