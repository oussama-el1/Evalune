import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { ExamType } from '@evalune/contracts'
import { matchRoutes, useBlocker, useNavigate } from 'react-router'
import { ConfirmDialog, Notice } from '@evalune/ui'
import { adjacentExamStep, examStepPath, examStepPattern, type ExamEditorStep } from './exam-builder-steps'

export function useExamEditorNavigation({ examId, step, examType, protect, pending, canonical, reviewAfterSave = false,
  allowWhenProtected, hasOtherPendingWrite }: {
  examId?: string
  step: ExamEditorStep
  examType?: ExamType
  protect: boolean
  pending: RefObject<boolean>
  canonical?: RefObject<string | null>
  reviewAfterSave?: boolean
  allowWhenProtected?: (pathname: string) => boolean
  hasOtherPendingWrite?: () => boolean
}) {
  const mounted = useRef(false)
  const acceptedLeave = useRef(false)
  const deferredProceed = useRef<(() => void) | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [advanceRequested, setAdvanceRequested] = useState<'clean' | 'saved' | null>(null)
  const navigate = useNavigate()
  const hasPendingWrite = () => pending.current || Boolean(hasOtherPendingWrite?.())
  const blocker = useBlocker(({ historyAction, nextLocation: { pathname } }) => {
    if (deferredProceed.current) return true
    if (!mounted.current || (!protect && !hasPendingWrite())) return false
    if (historyAction === 'REPLACE' && pathname === canonical?.current) return false
    if (!hasPendingWrite() && allowWhenProtected?.(pathname)) return false
    const path = examId ? examStepPattern(step) : '/teacher/exams/new'
    const next = matchRoutes([{ path }], pathname)?.[0]
    return !next || next.params.examId !== examId
  })

  useLayoutEffect(() => {
    acceptedLeave.current = false
    setWaiting(false)
  }, [step])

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

  useEffect(() => {
    if (!advanceRequested || pending.current) return
    // Consume the request against the committed editor state, including any edits made during the save.
    setAdvanceRequested(null)
    if (protect || (advanceRequested === 'saved' && reviewAfterSave) || acceptedLeave.current || blocker.state !== 'unblocked') return
    const next = adjacentExamStep(step, 1, examType)
    if (examId && next) void navigate(examStepPath(examId, next))
  }, [advanceRequested, blocker.state, examId, examType, navigate, pending, protect, reviewAfterSave, step])

  function confirmLeave() {
    if (blocker.state !== 'blocked' || acceptedLeave.current) return
    // ConfirmDialog also calls onClose after confirming, while a browser POP may still be replaying.
    acceptedLeave.current = true
    if (examId && hasPendingWrite()) {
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

  return {
    mounted, acceptedLeave, blocked: blocker.state === 'blocked' && !waiting, blockedPath: blocker.location?.pathname,
    waiting, confirmLeave, cancelLeave, finishWrite,
    requestAdvance: (reason: 'clean' | 'saved') => setAdvanceRequested(reason),
  }
}

export function ExamEditorLeaveDialog({ step, title = `Leave exam ${step}?`, navigation, uncertain, body }: {
  step: ExamEditorStep
  title?: string
  navigation: ReturnType<typeof useExamEditorNavigation>
  uncertain: boolean
  body?: string
}) {
  if (navigation.waiting) return <Notice tone="info" title="Waiting for the save request before leaving" />

  return (
    <ConfirmDialog open={navigation.blocked} title={title}
      body={body ?? (uncertain ? 'The last request may already have reached the server. If you leave, unsaved edits will be discarded and the save outcome may still be unknown.' : 'Your unsaved changes will be lost.')}
      confirmLabel="Leave" cancelLabel="Keep editing" onConfirm={navigation.confirmLeave} onClose={navigation.cancelLeave} danger />
  )
}
