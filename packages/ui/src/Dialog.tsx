import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button } from './Button'
import { cx } from './cx'
import { Icon } from './Icon'

/**
 * A modal dialog (prototype: Modal in ui.tsx), `showModal()` gives, for free:
 * - the dialog in the "top layer" (above everything);
 * - no clicking or tabbing behind it;
 * - focus moved into the dialog.
 * On close, focus goes back to whatever opened it.
 */
export function Dialog({ open, onClose, title, description, children, footer, tone = 'default', size = 'md' }: {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  tone?: 'default' | 'danger'
  size?: 'sm' | 'md' | 'lg'
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const element = dialog.current
    if (!element || !open) return
    const opener = document.activeElement as HTMLElement | null // to give focus back afterwards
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
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose() // a click on the backdrop, not inside
      }}
      onClose={(event) => {
        // Strict Mode can reopen the dialog before the cleanup's close event arrives.
        if (open && event.target === event.currentTarget && !event.currentTarget.open) onClose()
      }}
      className={cx(
        'm-auto w-[calc(100%-2rem)] rounded-xl bg-surface p-0 text-ink shadow-[0_24px_64px_-16px_rgba(23,27,26,.35)] open:animate-pop-in',
        { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' }[size],
      )}
    >
      {open && (
        <>
          <div className="flex items-start justify-between gap-4 px-6 pt-5">
            <h2 id={titleId} className={cx('text-section font-semibold', tone === 'danger' ? 'text-oxide' : 'text-ink')}>
              {title}
            </h2>
            <button
              type="button"
              aria-label="Close dialog"
              onClick={onClose}
              className="-mr-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-canvas"
            >
              <Icon name="x" />
            </button>
          </div>
          <div className="px-6 py-4 text-[14px] text-ink-2">
            {description && <div id={descriptionId}>{description}</div>}
            {children}
          </div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
        </>
      )}
    </dialog>
  )
}

/**
 * "Are you sure?". `onConfirm` may be async: the button shows a
 * spinner and the dialog stays open until it finishes; if it throws, the dialog stays open so the
 * caller can show what went wrong.
 */
export function ConfirmDialog({ open, onClose, onConfirm, title, body, confirmLabel, cancelLabel = 'Cancel', danger = false }: {
  open: boolean
  onClose: () => void
  onConfirm: () => void | Promise<void>
  title: string
  body: ReactNode
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
}) {
  const [busy, setBusy] = useState(false)

  async function confirm() {
    setBusy(true)
    try {
      await onConfirm()
      onClose()
    } catch {
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={busy ? () => {} : onClose}
      title={title}
      description={body}
      tone={danger ? 'danger' : 'default'}
      size="sm"
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>{cancelLabel}</Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={confirm}>{confirmLabel}</Button>
        </>
      }
    />
  )
}
