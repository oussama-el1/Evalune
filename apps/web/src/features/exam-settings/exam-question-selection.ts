import { useEffect, useRef, useState } from 'react'
import type { QuestionType } from '@evalune/contracts'
import { getQuestion } from '@/features/question-editor/api'
import { getAuthenticationGeneration } from '@/lib/api'

export const questionTypeLabels = { qcm_single: 'Single choice', qcm_multiple: 'Multiple choice', short: 'Short answer' }

export const questionIdPattern = /^(?:[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/i

export function sameQuestionOrder(left: readonly string[], right: readonly string[]) {
  return left.length === right.length && left.every((id, index) => id.toLowerCase() === right[index]?.toLowerCase())
}

type QuestionSummary = {
  ownerId: string
  text: string
  type: QuestionType
  points: number
  archived: boolean
}

export type QuestionDetails = { status: 'available'; question: QuestionSummary } | { status: 'unavailable' }

export async function readSelectionQuestion(id: string, organizationId: string, signal: AbortSignal): Promise<QuestionSummary | null> {
  const question = await getQuestion(id, signal)
  if (!question || typeof question.id !== 'string' || question.id.toLowerCase() !== id || question.organizationId !== organizationId ||
    typeof question.text !== 'string' || !question.text.trim() || !Number.isFinite(question.points) ||
    (question.type !== 'qcm_single' && question.type !== 'qcm_multiple' && question.type !== 'short') ||
    (question.archivedAt !== null && (typeof question.archivedAt !== 'string' || !Number.isFinite(Date.parse(question.archivedAt))))) return null
  return { ownerId: question.ownerId, text: question.text, type: question.type, points: question.points, archived: question.archivedAt !== null }
}

export function useSelectionQuestionDetails(ids: readonly string[], organizationId: string | undefined) {
  const entries = useRef(new Map<string, QuestionDetails>())
  const [details, setDetails] = useState<ReadonlyMap<string, QuestionDetails>>(entries.current)
  const [attempt, setAttempt] = useState(0)
  // Use a stable lookup set so moving rows does not restart their active detail reads.
  const lookupKey = [...new Set(ids.map((id) => id.toLowerCase()))].sort().join(',')
  const active = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!organizationId || !lookupKey) return
    const orgId: string = organizationId
    const controller = new AbortController()
    const authentication = getAuthenticationGeneration()
    const isCurrent = () => !controller.signal.aborted && authentication === getAuthenticationGeneration()
    active.current = controller
    const remaining = lookupKey.split(',').filter((id) => !entries.current.has(id))
    let index = 0

    async function loadDetails() {
      while (isCurrent() && index < remaining.length) {
        const id = remaining[index++]!
        const question = await readSelectionQuestion(id, orgId, controller.signal).catch(() => null)
        if (!isCurrent()) return
        // A confirmed editor write may have supplied newer metadata while this read was pending.
        if (!entries.current.has(id)) remember(id, question)
      }
    }

    queueMicrotask(() => {
      for (let worker = 0; worker < 3; worker += 1) void loadDetails()
    })

    return () => {
      controller.abort()
      if (active.current === controller) active.current = null
    }
  }, [attempt, lookupKey, organizationId])

  function remember(id: string, question: QuestionSummary | null) {
    entries.current.set(id, question ? { status: 'available', question } : { status: 'unavailable' })
    setDetails(new Map(entries.current))
  }

  function retry(id?: string) {
    active.current?.abort()
    if (id) entries.current.delete(id)
    else {
      for (const [key, entry] of entries.current) {
        if (entry.status !== 'available' || !entry.question.archived) entries.current.delete(key)
      }
    }
    setDetails(new Map(entries.current))
    setAttempt((value) => value + 1)
  }

  return { details, remember, retry }
}
