import { createContext, useCallback, useContext, useMemo, useReducer, useRef, type ReactNode } from 'react'

export type ToastTone = 'success' | 'info' | 'warning' | 'error'

export interface ToastInput {
  tone: ToastTone
  title: string
  body?: string
  action?: { label: string; to: string }
  duration?: number
}

export interface Toast extends Required<Pick<ToastInput, 'tone' | 'title' | 'duration'>> {
  id: number
  body?: string
  action?: { label: string; to: string }
}

export const MAX_TOASTS = 3
const DURATION: Record<ToastTone, number> = { success: 5000, info: 5000, warning: 8000, error: 8000 }

type Action = { type: 'add'; toast: Toast } | { type: 'dismiss'; id: number }

/**
 * The list of toasts on screen, changed only through actions. A reducer keeps every change rule in
 * one function: "add" keeps the newest MAX_TOASTS, "dismiss" removes one by id.
 */
function reducer(toasts: Toast[], action: Action): Toast[] {
  switch (action.type) {
    case 'add':
      return [...toasts, action.toast].slice(-MAX_TOASTS)
    case 'dismiss':
      return toasts.filter((toast) => toast.id !== action.id)
  }
}

interface ToastApi {
  show: (toast: ToastInput) => number
  dismiss: (id: number) => void
}

const ToastsContext = createContext<Toast[]>([])
const ToastApiContext = createContext<ToastApi | null>(null)

/**
 * Holds the toasts for the whole app.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, dispatch] = useReducer(reducer, [])
  const nextId = useRef(1)

  const show = useCallback((input: ToastInput) => {
    const id = nextId.current++
    dispatch({ type: 'add', toast: { ...input, id, duration: input.duration ?? DURATION[input.tone] } })
    return id
  }, [])
  const dismiss = useCallback((id: number) => dispatch({ type: 'dismiss', id }), [])
  const api = useMemo(() => ({ show, dismiss }), [show, dismiss])

  return (
    <ToastApiContext.Provider value={api}>
      <ToastsContext.Provider value={toasts}>{children}</ToastsContext.Provider>
    </ToastApiContext.Provider>
  )
}

export function useToast(): ToastApi {
  const api = useContext(ToastApiContext)
  if (!api) throw new Error('useToast() must be used inside <ToastProvider>.')
  return api
}

/** For <Toaster /> only. */
export function useToastList(): Toast[] {
  return useContext(ToastsContext)
}
