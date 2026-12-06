import type { PatchDraftExamRequest, PatchDraftExamResponse } from '@evalune/contracts'

export const MAX_DRAW_COUNT = 2_147_483_647
const fields = ['shuffleQuestions', 'shuffleOptions', 'drawCount'] as const
type DeliveryField = (typeof fields)[number]
export type DeliveryPatch = Pick<PatchDraftExamRequest, DeliveryField>
export type DeliveryDraft = Pick<PatchDraftExamResponse, 'shuffleQuestions' | 'shuffleOptions'> & {
  drawCount: { value: string; badInput?: boolean }
}

export function deliveryFromExam(exam: Readonly<PatchDraftExamResponse>): DeliveryDraft {
  return {
    shuffleQuestions: exam.shuffleQuestions,
    shuffleOptions: exam.shuffleOptions,
    drawCount: { value: exam.drawCount?.toString() ?? '' },
  }
}

function parseDrawCount({ value, badInput }: DeliveryDraft['drawCount']): number | null | undefined {
  if (badInput) return undefined
  if (value === '') return null
  const count = Number(value)
  return Number.isInteger(count) && count >= 1 && count <= MAX_DRAW_COUNT ? count : undefined
}

export function prepareDelivery(exam: Readonly<PatchDraftExamResponse>, draft: DeliveryDraft) {
  const drawCount = parseDrawCount(draft.drawCount)
  const patch: DeliveryPatch = {
    ...(draft.shuffleQuestions !== exam.shuffleQuestions && { shuffleQuestions: draft.shuffleQuestions }),
    ...(draft.shuffleOptions !== exam.shuffleOptions && { shuffleOptions: draft.shuffleOptions }),
    ...(drawCount !== undefined && drawCount !== exam.drawCount && { drawCount }),
  }
  return { patch, invalidDrawCount: drawCount === undefined }
}

function equivalent(field: DeliveryField, a: DeliveryDraft, b: DeliveryDraft): boolean {
  if (field !== 'drawCount') return a[field] === b[field]
  const first = parseDrawCount(a.drawCount)
  const second = parseDrawCount(b.drawCount)
  return first === undefined && second === undefined
    ? a.drawCount.value === b.drawCount.value && Boolean(a.drawCount.badInput) === Boolean(b.drawCount.badInput)
    : first === second
}

export function rebaseDelivery(server: DeliveryDraft, reference: DeliveryDraft, current: DeliveryDraft): DeliveryDraft {
  return {
    shuffleQuestions: equivalent('shuffleQuestions', reference, current) ? server.shuffleQuestions : current.shuffleQuestions,
    shuffleOptions: equivalent('shuffleOptions', reference, current) ? server.shuffleOptions : current.shuffleOptions,
    drawCount: equivalent('drawCount', reference, current) ? server.drawCount : current.drawCount,
  }
}

export function currentDeliveryErrors(errors: Record<string, string[]>, submitted: DeliveryDraft, current: DeliveryDraft): Partial<Record<DeliveryField, string[]>> {
  return Object.fromEntries(fields.flatMap((field) =>
    errors[field]?.length && equivalent(field, submitted, current) ? [[field, errors[field]]] : []))
}
