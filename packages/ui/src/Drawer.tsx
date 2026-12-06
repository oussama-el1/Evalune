import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from './cx'
import { Icon } from './Icon'

/** Escape closes the open dialog that has the focus, once per key press. */
function closeFocusedDialogOnEscape(event: KeyboardEvent<HTMLDialogElement>): void {
  if (event.key !== 'Escape' || event.defaultPrevented) return
  if (!(event.target instanceof Element)) return

  const focused = event.target.closest('dialog')
  if (!focused?.open || !event.currentTarget.contains(focused)) return

  // Repeated Escapes can make the browser's close request non-cancelable, so we close it ourselves.
  event.preventDefault()
  if (event.repeat) return

  const allowed = focused.dispatchEvent(new Event('cancel', { cancelable: true }))
  if (allowed && focused.open) focused.close()
}

/**
 * A panel that slides in from the right (prototype: Drawer in ui.tsx). Built on `showModal()` like Dialog:
 * it sits above the page, Escape and a backdrop click close it, and focus returns to the opener.
 */
export function Drawer({ open, onClose, title, description, children, footer, size = 'md' }: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  size?: 'md' | 'lg'
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const element = dialog.current
    if (!element || !open) return
    const opener = document.activeElement as HTMLElement | null
    element.showModal()
    return () => {
      element.close()
      opener?.focus()
    }
  }, [open])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onKeyDown={closeFocusedDialogOnEscape}
      onCancel={(event) => {
        // React passes a nested dialog's Escape up to this one; only our own closes the panel.
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      onClose={(event) => {
        // Strict Mode can reopen the drawer before a close queued by cleanup arrives.
        if (open && event.target === event.currentTarget && !event.currentTarget.open) onClose()
      }}
      className={cx(
        'my-0 mr-0 ml-auto h-dvh max-h-none w-full max-w-none bg-surface p-0 text-ink',
        { md: 'sm:max-w-[480px]', lg: 'sm:max-w-[640px]' }[size],
      )}
    >
      {open && (
        <div className="anim-slide flex h-full flex-col border-l border-line">
          <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
            <div className="min-w-0">
              <h2 id={titleId} className="text-section font-semibold text-ink wrap-anywhere">{title}</h2>
              {description && <div id={descriptionId} className="mt-0.5 text-meta text-muted">{description}</div>}
            </div>
            <button
              type="button"
              aria-label="Close panel"
              onClick={onClose}
              className="-mr-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-canvas"
            >
              <Icon name="x" />
            </button>
          </div>
          <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
        </div>
      )}
    </dialog>
  )
}
