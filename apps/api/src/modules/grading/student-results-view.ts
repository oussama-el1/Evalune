// Owner: Member 3
// US-39: what a student may see of their own result (decisions E12, G2, G12). Pure functions, unit-tested.
import type { ExamStatus, ResultsVisibility, StudentResultQuestion, StudentResultState } from '@evalune/contracts'
import type { FrozenQuestion } from './qcm-scoring'

/**
 * The state of a submitted attempt. Only a frozen AttemptResult (written by the US-38 publish) makes it
 * `published`; without one the student sees a state and nothing else.
 */
export function studentResultState(examStatus: ExamStatus, hasResult: boolean): StudentResultState {
  return hasResult ? 'published' : unpublishedState(examStatus)
}

/** The state of a submitted attempt that has no AttemptResult. */
export function unpublishedState(examStatus: ExamStatus): Exclude<StudentResultState, 'published'> {
  // A cancelled exam never publishes. A published exam without a row for this attempt cannot happen
  // (every submitted attempt gets one), but "not published" is the safe answer if it ever does.
  return examStatus === 'cancelled' || examStatus === 'results_published' ? 'not_published' : 'pending'
}

export interface QuestionInput {
  questionId: string
  question: FrozenQuestion
  /** Option ids in the order this student saw them; empty means the frozen order. */
  optionOrder: readonly string[]
  answer: { selectedOptionIds: readonly string[]; text: string | null } | null
  grade: { finalScore: number | null; comment: string | null } | null
}

/**
 * One question of a published result. The key, the reference answer and the teacher's comment are added
 * only with `score_and_corrections`; with `score_only` the fields are left out entirely. AI fields and the
 * automatic score are never read here.
 */
export function toStudentQuestion(input: QuestionInput, number: number, visibility: ResultsVisibility): StudentResultQuestion {
  const { question } = input
  const view: StudentResultQuestion = {
    number,
    questionId: input.questionId,
    type: question.type,
    text: question.text,
    points: question.points,
    score: input.grade?.finalScore ?? 0,
    options: orderOptions(question.options, input.optionOrder),
    selectedOptionIds: [...(input.answer?.selectedOptionIds ?? [])],
    answerText: input.answer?.text ?? null,
  }
  if (visibility !== 'score_and_corrections') return view
  return {
    ...view,
    correctOptionIds: [...question.correctOptionIds],
    referenceAnswer: question.type === 'short' ? question.referenceAnswer : null,
    comment: input.grade?.comment ?? null,
  }
}

function orderOptions(options: FrozenQuestion['options'], order: readonly string[]): { id: string; text: string }[] {
  if (order.length === 0) return options.map(({ id, text }) => ({ id, text }))
  const rank = new Map(order.map((id, index) => [id, index]))
  return [...options]
    .sort((a, b) => (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER))
    .map(({ id, text }) => ({ id, text }))
}
