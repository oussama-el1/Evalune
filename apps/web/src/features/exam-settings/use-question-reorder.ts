import { useEffect, useRef, useState, type PointerEvent } from 'react'

type DropTarget = { id: string; edge: 'before' | 'after' }

export function useQuestionReorder(ids: readonly string[], disabled: boolean, onDrop: (id: string, target: DropTarget) => void) {
  const list = useRef<HTMLOListElement>(null)
  const gesture = useRef<{ id: string; pointerId: number; startY: number; dragged: boolean } | null>(null)
  const suppressClick = useRef(false)
  const [preview, setPreview] = useState<{ id: string; target: DropTarget | null } | null>(null)

  useEffect(() => {
    gesture.current = null
    setPreview(null)
  }, [ids, disabled])

  function targetAt(event: PointerEvent<HTMLButtonElement>, source: string): DropTarget | null {
    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-question-row]')
    const id = row?.dataset.questionRow
    if (!row || !id || id === source || !list.current?.contains(row)) return null
    const bounds = row.getBoundingClientRect()
    return { id, edge: event.clientY < bounds.top + bounds.height / 2 ? 'before' : 'after' }
  }

  function cancel() {
    gesture.current = null
    setPreview(null)
  }

  function handle(id: string, disabled: boolean) {
    return {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (event.button !== 0 || !event.isPrimary || gesture.current) return
        suppressClick.current = false
        if (disabled) return
        gesture.current = { id, pointerId: event.pointerId, startY: event.clientY, dragged: false }
        event.currentTarget.setPointerCapture?.(event.pointerId)
      },
      onPointerMove(event: PointerEvent<HTMLButtonElement>) {
        const current = gesture.current
        if (disabled || current?.pointerId !== event.pointerId || current.id !== id) return
        if (!current.dragged) {
          if (Math.abs(event.clientY - current.startY) < 5) return
          event.currentTarget.focus({ preventScroll: true })
        }
        current.dragged = true
        suppressClick.current = true
        const target = targetAt(event, id)
        setPreview((previous) => previous?.id === id && previous.target?.id === target?.id &&
          previous.target?.edge === target?.edge ? previous : { id, target })
      },
      onPointerUp(event: PointerEvent<HTMLButtonElement>) {
        const current = gesture.current
        if (current?.pointerId !== event.pointerId || current.id !== id) return
        cancel()
        const target = !disabled && current.dragged ? targetAt(event, id) : null
        if (target) onDrop(id, target)
      },
      onPointerCancel: cancelPointer,
      onLostPointerCapture: cancelPointer,
    }
  }

  function cancelPointer(event: PointerEvent<HTMLButtonElement>) {
    if (gesture.current?.pointerId === event.pointerId) cancel()
  }

  function cancelDrag() {
    if (!gesture.current?.dragged) return false
    cancel()
    return true
  }

  function ignoreClick(detail: number) {
    if (!detail || !suppressClick.current) return false
    suppressClick.current = false
    return true
  }

  return { list, handle, preview, cancelDrag, ignoreClick }
}
