import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { RecoverAttemptResponse, StartAttemptResponse } from '@evalune/contracts'
import { getAuthenticationGeneration } from '@/lib/api'
import { attemptApi } from './attempt-api'
import { AnswerAutosave } from './answer-autosave'

export function useAnswerAutosave({ attemptId, observation, eligible, localDeadline, recover }: {
  attemptId: string
  observation: { value: StartAttemptResponse | RecoverAttemptResponse; receivedAt: number } | null
  eligible: boolean
  localDeadline: number | null
  recover: () => Promise<RecoverAttemptResponse | null>
}) {
  const generation = useRef(getAuthenticationGeneration())
  const latest = useRef({ eligible, localDeadline, recover })
  latest.current = { eligible, localDeadline, recover }
  const [owner] = useState(() => new AnswerAutosave({
    attemptId,
    isScopeActive: () => generation.current === getAuthenticationGeneration() && !generation.current.ended,
    send: (questionId, payload, signal) => attemptApi.saveAnswer(attemptId, questionId, payload, signal),
    recover: async () => {
      const value = await latest.current.recover()
      if (!value) throw new Error('Attempt Recovery is unavailable.')
      return value
    },
    canWrite: () => latest.current.eligible && latest.current.localDeadline !== null
      && performance.now() < latest.current.localDeadline,
  }))

  useSyncExternalStore(owner.subscribe, owner.getRevision, owner.getRevision)
  useLayoutEffect(() => { owner.activate(); return () => owner.retire() }, [owner])
  useEffect(() => {
    if (observation) owner.observe(observation.value, observation.receivedAt)
  }, [owner, observation?.value, observation?.receivedAt])
  useEffect(() => { owner.eligibilityChanged() }, [owner, eligible, localDeadline])
  return owner
}
