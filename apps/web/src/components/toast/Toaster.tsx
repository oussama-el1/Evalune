import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { cx, Icon, type IconName } from '@evalune/ui'
import { useToast, useToastList, type Toast, type ToastTone } from './ToastProvider'

const look: Record<ToastTone, { icon: IconName; color: string }> = {
  success: { icon: 'check', color: 'text-leaf' },
  info: { icon: 'info', color: 'text-ocean' },
  warning: { icon: 'alert', color: 'text-signal-ink' },
  error: { icon: 'alert', color: 'text-oxide' },
}

function ToastCard({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const paused = hovered || focused
  const remaining = useRef(toast.duration)

  useEffect(() => {
    if (paused || !Number.isFinite(remaining.current)) return
    const startedAt = Date.now()
    const timer = setTimeout(() => onDismiss(toast.id), remaining.current)
    return () => {
      clearTimeout(timer)
      remaining.current -= Date.now() - startedAt
    }
  }, [paused, toast.id, onDismiss])

  const { icon, color } = look[toast.tone]
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className="flex animate-toast-in gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-[0_12px_32px_-12px_rgba(23,27,26,.3)]"
    >
      <Icon name={icon} className={cx('mt-0.5 shrink-0', color)} />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold text-ink">{toast.title}</p>
        {toast.body && <p className="mt-0.5 text-meta text-muted">{toast.body}</p>}
        {toast.action && (
          <Link
            to={toast.action.to}
            onClick={() => onDismiss(toast.id)}
            className="mt-1 inline-block text-meta font-medium text-ever hover:underline"
          >
            {toast.action.label}
          </Link>
        )}
      </div>
      <button
        type="button"
        aria-label={`Dismiss: ${toast.title}`}
        onClick={() => onDismiss(toast.id)}
        className="-mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-canvas"
      >
        <Icon name="x" size={14} />
      </button>
    </div>
  )
}

export function Toaster() {
  const toasts = useToastList()
  const { dismiss } = useToast()
  const errors = toasts.filter((toast) => toast.tone === 'error')
  const others = toasts.filter((toast) => toast.tone !== 'error')
  return (
    <section aria-label="Notifications" className="pointer-events-none fixed bottom-4 right-4 z-[90] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2 [&>*]:pointer-events-auto">
      <div aria-live="polite" className="flex flex-col gap-2">
        {others.map((toast) => <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} />)}
      </div>
      <div aria-live="assertive" className="flex flex-col gap-2">
        {errors.map((toast) => <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} />)}
      </div>
    </section>
  )
}
