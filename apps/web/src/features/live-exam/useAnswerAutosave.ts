import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { RecoverAttemptResponse } from '@evalune/contracts'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { attemptApi } from './attempt-api'
import { AnswerAutosave } from './answer-autosave'

export function useAnswerAutosave({ attemptId, observation, eligible, terminal, localDeadline, recover, getCredential }: {
  attemptId: string
  observation: { value: RecoverAttemptResponse; receivedAt: number } | null
  eligible: boolean
  terminal: boolean
  localDeadline: number | null
  getCredential: () => string | undefined
  recover: () => Promise<RecoverAttemptResponse | null>
}) {
  const generation = useRef(getAuthenticationGeneration())
  const latest = useRef({ eligible, localDeadline, recover, getCredential })
  latest.current = { eligible, localDeadline, recover, getCredential }
  const [owner] = useState(() => new AnswerAutosave({
    attemptId,
    isScopeActive: () => generation.current === getAuthenticationGeneration() && !generation.current.ended,
    credential: () => latest.current.getCredential(),
    send: (questionId, payload, signal) => {
      const token = latest.current.getCredential()
      if (!token) throw new ApiError(403, 'EXAM_CONNECTION_REQUIRED', 'Reconnect to your exam to continue.')
      return attemptApi.saveAnswer(attemptId, questionId, payload, AbortSignal.any([signal, AbortSignal.timeout(8000)]), token)
    },
    recover: async () => {
      const value = await latest.current.recover()
      if (!value) throw new Error('Attempt Recovery is unavailable.')
      return value
    },
    canWrite: () => latest.current.eligible && Boolean(latest.current.getCredential()) && latest.current.localDeadline !== null
      && performance.now() < latest.current.localDeadline,
  }))

  useSyncExternalStore(owner.subscribe, owner.getRevision, owner.getRevision)
  useLayoutEffect(() => {
    if (terminal) return
    owner.activate()
    return () => owner.retire()
  }, [owner, terminal])
  useLayoutEffect(() => {
    if (observation) owner.observe(observation.value, observation.receivedAt)
  }, [owner, observation?.value, observation?.receivedAt])
  useEffect(() => { owner.eligibilityChanged() }, [owner, eligible, localDeadline])
  return owner
}
