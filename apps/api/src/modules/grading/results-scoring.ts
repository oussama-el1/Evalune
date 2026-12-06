// Owner: Member 3
// Pure rules for publishing results (US-38, decisions G2, S4, G11). No database here, so they are easy to test.
import type { ResultsScoreBand } from '@evalune/contracts'
import { roundScore } from './qcm-scoring'

/** The integrity decision of one attempt (S4). `accept` changes nothing. */
export interface AttemptDecision {
  decision: 'accept' | 'penalty' | 'cancel'
  penaltyPoints: number | null
}

export interface AttemptScoreInput {
  attemptId: string
  studentId: string
  /** The questions this attempt was given (a question pool gives each student a subset, E6). */
  questionIds: readonly string[]
  /** Frozen points of every exam question. */
  points: ReadonlyMap<string, number>
  /** This attempt's final score per question; a question without a grade (not answered) counts 0. */
  finalScores: ReadonlyMap<string, number>
  decision?: AttemptDecision
}

/** One future `AttemptResult` row. */
export interface ComputedResult {
  attemptId: string
  studentId: string
  totalScore: number
  maxScore: number
  penaltyPoints: number
  finalScore: number
  cancelled: boolean
}

/**
 * total = sum of the final scores; max = frozen points of the attempt's questions;
 * final = total − penalty, never below 0; a cancelled attempt has a final score of 0 (S4).
 */
export function computeAttemptResult(input: AttemptScoreInput): ComputedResult {
  let total = 0
  let max = 0
  for (const questionId of input.questionIds) {
    max += input.points.get(questionId) ?? 0
    total += input.finalScores.get(questionId) ?? 0
  }
  const cancelled = input.decision?.decision === 'cancel'
  const penalty = input.decision?.decision === 'penalty' ? Math.max(0, input.decision.penaltyPoints ?? 0) : 0
  const totalScore = roundScore(total)
  return {
    attemptId: input.attemptId,
    studentId: input.studentId,
    totalScore,
    maxScore: roundScore(max),
    penaltyPoints: roundScore(penalty),
    finalScore: cancelled ? 0 : roundScore(Math.max(0, totalScore - penalty)),
    cancelled,
  }
}

const BANDS = [
  { label: '0–19%', from: 0 },
  { label: '20–39%', from: 20 },
  { label: '40–59%', from: 40 },
  { label: '60–79%', from: 60 },
  { label: '80–100%', from: 80 },
] as const

/** Five bands of final score as a % of the maximum. Cancelled attempts have no score, so they are left out. */
export function scoreBands(results: readonly Pick<ComputedResult, 'finalScore' | 'maxScore' | 'cancelled'>[]): ResultsScoreBand[] {
  const counts: number[] = BANDS.map(() => 0)
  for (const result of results) {
    if (result.cancelled) continue
    const percent = result.maxScore > 0 ? (result.finalScore / result.maxScore) * 100 : 0
    let band = 0
    for (let i = BANDS.length - 1; i >= 0; i--) {
      if (percent >= BANDS[i]!.from) {
        band = i
        break
      }
    }
    counts[band]!++
  }
  return BANDS.map((band, i) => ({ label: band.label, studentCount: counts[i]! }))
}
