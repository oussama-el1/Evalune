// Owner: Member 3
// US-40: reads the scores statistics and exports are built from (decision G13). Read-only: Analytics writes
// only `export_jobs`.
import type { AnalyticsAttemptScope } from '@evalune/contracts'
import type { PrismaService } from '../../prisma/prisma.service'
import type { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import type { GradingDataService, ExamQuestionRow } from '../grading/grading-data'
import { computeAttemptResult, type AttemptDecision } from '../grading/results-scoring'
import { percentOf, timeSpentMinutes } from './analytics-math'

/** One submitted attempt with its score, from the published row or computed live. */
export interface ScoredAttempt {
  attemptId: string
  studentId: string
  /** The attempt was flagged by integrity (attempt status `flagged`). */
  flagged: boolean
  startedAt: Date | null
  submittedAt: Date | null
  timeSpentMinutes: number | null
  /** The questions this attempt was given (E6), in exam order. */
  questionIds: string[]
  /** Final score per question; a question without a grade counts 0. */
  scores: Map<string, number>
  /** Questions with a non-blank answer. */
  answered: Set<string>
  totalScore: number
  maxScore: number
  penaltyPoints: number
  finalScore: number
  cancelled: boolean
  percent: number
  /** Integrity alerts of this attempt. */
  alerts: number
}

export interface ExamScores {
  examId: string
  questions: ExamQuestionRow[]
  /** Every submitted attempt, before the `attempts` filter. Ordered by submit time. */
  attempts: ScoredAttempt[]
  /** True when no `AttemptResult` exists yet: the scores are the live grades (G2). */
  provisional: boolean
}

/** Where the scores come from: Analytics' own reads, and the other modules' services (architecture.md). */
export interface ScoreSources {
  prisma: PrismaService
  /** The frozen questions (ExamsService.frozenSelection). */
  data: GradingDataService
  /** The answers of submitted attempts. */
  sessions: ExamSessionsService
}

/**
 * Scores of several exams at once (the index and the trend need many; one query per table, not per exam).
 *
 * - **Published** (an `AttemptResult` exists for the attempt): total, max, penalty, final and cancelled come from
 *   that frozen row, so statistics match what students see (US-39).
 * - **Not yet published:** computed live with the US-38 rule (`computeAttemptResult`) from
 *   `AnswerGrade.finalScore` and the integrity decisions, and the exam is marked `provisional`.
 * Per-question scores always come from `AnswerGrade.finalScore`: they no longer change once results are
 * published (G2), so they add up to the frozen total.
 */
export async function loadExamScores(sources: ScoreSources, examIds: readonly string[]): Promise<Map<string, ExamScores>> {
  const { prisma: db, data, sessions } = sources
  const ids = [...new Set(examIds)]
  const out = new Map<string, ExamScores>()
  if (ids.length === 0) return out

  // Questions through GradingDataService (ExamsService.frozenSelection), answers through ExamSessionsService.
  // TODO(Member 2, C7): submitted attempts with the questions each one received are still read here, as in
  // ResultsPublicationService.loadSnapshot, until an ExamSessionsService method returns them.
  // TODO(Member 4, C7): integrity decisions and events are Member 4's. Swap for IntegrityService.getDecisions(examId)
  // and IntegrityService.countAlerts(attemptIds, tx) (on origin/feat/m4-integrity-alerts, not merged yet).
  const questionLists = await Promise.all(ids.map((id) => data.examQuestions(id)))
  const [answerLists, attempts, grades, results, decisions] = await Promise.all([
    Promise.all(ids.map((id, index) => sessions.listAnswers(id, questionLists[index]!.map((row) => row.questionId)))),
    db.attempt.findMany({
      where: { examId: { in: ids }, submittedAt: { not: null } },
      orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        examId: true,
        studentId: true,
        status: true,
        startedAt: true,
        submittedAt: true,
        attemptQuestions: { select: { examQuestion: { select: { questionId: true } } } },
      },
    }),
    db.answerGrade.findMany({
      where: { examId: { in: ids } },
      select: { attemptId: true, questionId: true, finalScore: true },
    }),
    db.attemptResult.findMany({
      where: { examId: { in: ids } },
      select: { attemptId: true, totalScore: true, maxScore: true, penaltyPoints: true, finalScore: true, cancelled: true },
    }),
    db.integrityDecision.findMany({
      where: { examId: { in: ids } },
      select: { attemptId: true, decision: true, penaltyPoints: true },
    }),
  ])
  const alerts = await countAlerts(db, attempts.map((attempt) => attempt.id))

  const scores = new Map<string, Map<string, number>>()
  for (const grade of grades) {
    if (!scores.has(grade.attemptId)) scores.set(grade.attemptId, new Map())
    scores.get(grade.attemptId)!.set(grade.questionId, grade.finalScore?.toNumber() ?? 0)
  }
  const answered = new Map<string, Set<string>>()
  for (const answer of answerLists.flat()) {
    const blank = answer.selectedOptionIds.length === 0 && !(answer.text ?? '').trim()
    if (blank) continue
    if (!answered.has(answer.attemptId)) answered.set(answer.attemptId, new Set())
    answered.get(answer.attemptId)!.add(answer.questionId)
  }
  const resultByAttempt = new Map(results.map((row) => [row.attemptId, row]))
  const decisionByAttempt = new Map<string, AttemptDecision>(decisions.map((row) => [
    row.attemptId,
    { decision: row.decision, penaltyPoints: row.penaltyPoints?.toNumber() ?? null },
  ]))

  ids.forEach((examId, index) => {
    const questions = questionLists[index]!
    const points = new Map(questions.map((row) => [row.questionId, row.question.points]))
    const order = new Map(questions.map((row, position) => [row.questionId, position]))
    const allQuestionIds = questions.map((row) => row.questionId)
    let published = 0

    const scored = attempts.filter((attempt) => attempt.examId === examId).map((attempt): ScoredAttempt => {
      const given = attempt.attemptQuestions.map((row) => row.examQuestion.questionId).filter((id) => order.has(id))
      const questionIds = given.length > 0 ? given.sort((a, b) => order.get(a)! - order.get(b)!) : allQuestionIds
      const attemptScores = scores.get(attempt.id) ?? new Map<string, number>()
      const frozen = resultByAttempt.get(attempt.id)
      if (frozen) published++
      const result = frozen
        ? {
            totalScore: frozen.totalScore.toNumber(),
            maxScore: frozen.maxScore.toNumber(),
            penaltyPoints: frozen.penaltyPoints.toNumber(),
            finalScore: frozen.finalScore.toNumber(),
            cancelled: frozen.cancelled,
          }
        : computeAttemptResult({
            attemptId: attempt.id,
            studentId: attempt.studentId,
            questionIds,
            points,
            finalScores: attemptScores,
            decision: decisionByAttempt.get(attempt.id),
          })
      return {
        attemptId: attempt.id,
        studentId: attempt.studentId,
        flagged: attempt.status === 'flagged',
        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt,
        timeSpentMinutes: timeSpentMinutes(attempt.startedAt, attempt.submittedAt),
        questionIds,
        scores: attemptScores,
        answered: answered.get(attempt.id) ?? new Set(),
        totalScore: result.totalScore,
        maxScore: result.maxScore,
        penaltyPoints: result.penaltyPoints,
        finalScore: result.finalScore,
        cancelled: result.cancelled,
        percent: percentOf(result.finalScore, result.maxScore),
        alerts: alerts.get(attempt.id) ?? 0,
      }
    })
    out.set(examId, { examId, questions, attempts: scored, provisional: published === 0 })
  })
  return out
}

/** The attempts that count for a given `attempts` filter (G13). */
export function selectAttempts(attempts: readonly ScoredAttempt[], scope: AnalyticsAttemptScope): ScoredAttempt[] {
  return attempts.filter((attempt) => {
    if (attempt.cancelled) return scope === 'include_cancelled'
    if (attempt.flagged) return scope !== 'exclude_flagged'
    return true
  })
}

/**
 * Alerts per attempt, with the same rule as Member 4's `IntegrityService.countAlerts` (ALERT_EVENT_FILTER on
 * origin/feat/m4-integrity-alerts): an event that counts as a violation, a second session, or out of area.
 * TODO(Member 4, C7): replace with `this.integrity.countAlerts(attemptIds, tx)` once it is merged.
 */
async function countAlerts(db: PrismaService, attemptIds: string[]): Promise<Map<string, number>> {
  if (attemptIds.length === 0) return new Map()
  const rows = await db.integrityEvent.groupBy({
    by: ['attemptId'],
    where: {
      attemptId: { in: attemptIds },
      OR: [{ countsAsViolation: true }, { type: 'SECOND_SESSION' }, { type: 'OUT_OF_AREA' }],
    },
    _count: { _all: true },
  })
  return new Map(rows.map((row) => [row.attemptId, row._count._all]))
}
