import { useEffect, useRef, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { cx } from '@evalune/ui'

/**
 * The phone versions of the sidebars
 */
export function NavSheet({ open, onClose, side, label, children }: {
  open: boolean
  onClose: () => void
  side: 'left' | 'bottom'
  label: string
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { pathname } = useLocation()
  const openedAt = useRef(pathname)

  useEffect(() => {
    const element = dialog.current
    if (!element || !open) return
    const opener = document.activeElement as HTMLElement | null
    openedAt.current = pathname
    element.showModal()
    return () => {
      element.close()
      opener?.focus()
    }
  }, [open])

  useEffect(() => {
    if (open && pathname !== openedAt.current) onClose()
  }, [pathname, open, onClose])

  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      onClose={() => {
        if (open) onClose()
      }}
      className={cx(
        'max-h-none max-w-none bg-surface p-0 text-ink',
        side === 'left'
          ? 'm-0 h-dvh w-[280px] max-w-[85vw] border-r border-line open:animate-slide-in'
          : 'mx-0 mb-0 mt-auto w-full rounded-t-2xl p-4 open:animate-toast-in',
      )}
    >
      {open && children}
    </dialog>
  )
}
