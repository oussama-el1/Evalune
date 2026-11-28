import { useEffect, useRef, useState, type RefObject } from 'react'
import { matchRoutes, useBlocker } from 'react-router'
import { ConfirmDialog, Notice } from '@evalune/ui'

export type ExamEditorStep = 'basics' | 'schedule'

export const examStepPattern = (step: ExamEditorStep) => `/teacher/exams/:examId/edit/${step}`
export const examStepPath = (examId: string, step: ExamEditorStep) =>
  examStepPattern(step).replace(':examId', encodeURIComponent(examId))

export function useExamEditorNavigation({ examId, step, protect, pending, canonical }: {
  examId?: string
  step: ExamEditorStep
  protect: boolean
  pending: RefObject<boolean>
  canonical?: RefObject<string | null>
}) {
  const mounted = useRef(false)
  const acceptedLeave = useRef(false)
  const deferredProceed = useRef<(() => void) | null>(null)
  const [waiting, setWaiting] = useState(false)
  const blocker = useBlocker(({ historyAction, nextLocation: { pathname } }) => {
    if (deferredProceed.current) return true
    if (!mounted.current || (!protect && !pending.current)) return false
    if (historyAction === 'REPLACE' && pathname === canonical?.current) return false
    const path = examId ? examStepPattern(step) : '/teacher/exams/new'
    const next = matchRoutes([{ path }], pathname)?.[0]
    return !next || next.params.examId !== examId
  })

  useEffect(() => {
    if (!protect && !acceptedLeave.current && blocker.state === 'blocked') blocker.reset()
  }, [blocker, protect])

  useEffect(() => {
    if (!protect) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [protect])

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  function confirmLeave() {
    if (blocker.state !== 'blocked' || acceptedLeave.current) return
    // ConfirmDialog also calls onClose after confirming, while a browser POP may still be replaying.
    acceptedLeave.current = true
    if (examId && pending.current) {
      // Keep the confirmed history action even if another navigation is attempted while waiting.
      deferredProceed.current = blocker.proceed
      setWaiting(true)
      return
    }
    blocker.proceed()
  }

  function finishWrite() {
    const proceed = deferredProceed.current
    deferredProceed.current = null
    if (mounted.current && proceed) proceed()
  }

  function cancelLeave() {
    if (blocker.state === 'blocked' && !acceptedLeave.current) blocker.reset()
  }

  return { mounted, acceptedLeave, blocked: blocker.state === 'blocked' && !waiting, waiting, confirmLeave, cancelLeave, finishWrite }
}

export function ExamEditorLeaveDialog({ step, navigation, uncertain }: {
  step: ExamEditorStep
  navigation: ReturnType<typeof useExamEditorNavigation>
  uncertain: boolean
}) {
  if (navigation.waiting) return <Notice tone="info" title="Waiting for the save request before leaving" />

  return (
    <ConfirmDialog open={navigation.blocked} title={step === 'basics' ? 'Leave exam basics?' : 'Leave exam schedule?'}
      body={uncertain ? 'The last request may already have reached the server. If you leave, unsaved edits will be discarded and the save outcome may still be unknown.' : 'Your unsaved changes will be lost.'}
      confirmLabel="Leave" cancelLabel="Keep editing" onConfirm={navigation.confirmLeave} onClose={navigation.cancelLeave} danger />
  )
}
