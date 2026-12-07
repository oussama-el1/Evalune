// Owner: Member 3
import { HttpStatus, Inject, Injectable, Logger, OnApplicationBootstrap, Optional } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import {
  LOW_CONFIDENCE_THRESHOLD,
  type AiSuggestionStatus,
  type GradingStudent,
  type ShortAnswerGradingResponse,
  type ShortAnswerQueueItem,
  type ShortAnswerQueueResponse,
  type SuggestionStreamEvent,
} from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { AttemptSubmitted } from '../../common/events'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { REDIS_CLIENT, type RedisClient } from '../../redis/redis.constants'
import { AuditService } from '../access-control/audit.service'
import { AiClientService, AiServiceError, type ShortScoreInput, type ShortScoreResult } from '../ai-client/ai-client.service'
import { AiJobQueue } from '../ai-client/ai-job-queue'
import { checkAiRateLimit } from '../ai-client/ai-rate-limit'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { ExamsService, type ExamAccessInfo } from '../exams/exams.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { UsersService } from '../users/users.service'
import type { SetFinalGradeDto } from './dto/set-final-grade.dto'
import { SCORES_CHANGED, type ScoresChanged } from './grading-events'
import type { ShortAnswerQueueQueryDto } from './dto/short-answer-queue-query.dto'
import {
  assertGradable,
  GRADABLE_STATUSES,
  invalid,
  isShortRow,
  GradingDataService,
  notFound,
  type ExamQuestionRow,
} from './grading-data'
import { roundScore, type FrozenQuestion } from './qcm-scoring'

/** The Redis queue of automatic suggestions (ai-client). A job is an answer id. */
export const SHORT_SCORE_QUEUE = 'short-score'
/** The AI service stops at 90 s; 3 tries, 10 s then 60 s apart, cover a short outage (G9). */
const QUEUE_OPTIONS = { timeoutMs: 100_000, maxAttempts: 3, backoffMs: [10_000, 60_000] }
/** "Ask AI again" costs an OpenAI call: at most this many per teacher per minute (ai-service.md). */
/** The review page streams a suggestion for every answer without one (G9), so this allows quick "Next" clicks. */
const SUGGESTIONS_PER_MINUTE = 30
/** While a teacher's stream runs, nobody else may start one on the same answer. */
const STREAM_LOCK_SECONDS = 120

const REASON_BLANK = 'No answer was given.'
const REASON_MANUAL = 'This answer must be graded by hand.'
const REASON_UNAVAILABLE = 'The AI was unavailable. Grade by hand or try again later.'
const REASON_NOT_GRADABLE = 'The exam is no longer being graded.'

interface GradeRecord {
  answerId: string
  attemptId: string
  examId: string
  questionId: string
  aiStatus: AiSuggestionStatus | null
  aiScore: Prisma.Decimal | null
  aiReason: string | null
  aiConfidence: Prisma.Decimal | null
  finalScore: Prisma.Decimal | null
  comment: string | null
  confirmedById: string | null
  confirmedAt: Date | null
}

/** Everything one answer route needs, after the ownership checks. */
interface OwnedShortAnswer {
  exam: ExamAccessInfo
  question: ExamQuestionRow
  answer: { id: string; attemptId: string; text: string | null; studentId: string }
  grade: GradeRecord
}

interface NewShortGrade {
  answerId: string
  attemptId: string
  questionId: string
  text: string | null
}

const gradeSelect = {
  answerId: true,
  attemptId: true,
  examId: true,
  questionId: true,
  aiStatus: true,
  aiScore: true,
  aiReason: true,
  aiConfidence: true,
  finalScore: true,
  comment: true,
  confirmedById: true,
  confirmedAt: true,
} as const

const num = (value: Prisma.Decimal | null): number | null => (value === null ? null : value.toNumber())
const isBlank = (text: string | null) => text === null || text.trim() === ''

/**
 * US-35: short answers get an AI suggestion (score, one-line reason, confidence) and the exam owner confirms
 * the final score. The AI never writes `finalScore`; only PUT final-grade does (G9).
 */
@Injectable()
export class ShortAnswerGradingService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ShortAnswerGradingService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly exams: ExamsService,
    private readonly sessions: ExamSessionsService,
    private readonly data: GradingDataService,
    private readonly organizations: OrganizationsService,
    private readonly users: UsersService,
    private readonly ai: AiClientService,
    private readonly queue: AiJobQueue,
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  /** Starts the worker, then queues every suggestion still pending (the database is the source of truth). */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.queue.process(SHORT_SCORE_QUEUE, {
        run: (answerId, signal) => this.runSuggestion(answerId, signal),
        onGiveUp: (answerId, error) => this.markFailed(answerId, failureReason(error), true),
      }, QUEUE_OPTIONS)
      const pending = await this.prisma.answerGrade.findMany({ where: { aiStatus: 'pending' }, select: { answerId: true } })
      await this.enqueue(pending.map((grade) => grade.answerId))
    } catch (error) {
      this.logger.error(`The short-answer worker did not start: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * `attempt.submitted`: one grade per short answer (G1). A blank answer gets a ready suggestion of 0 with no AI
   * call; any other one is pending and queued after the insert. Safe to run twice for the same attempt.
   */
  async gradeSubmission(event: AttemptSubmitted): Promise<number> {
    const shortIds = new Set((await this.data.examQuestions(event.examId)).filter(isShortRow).map((row) => row.questionId))
    const rows = event.answers
      .filter((answer) => shortIds.has(answer.questionId))
      .map((answer) => ({ answerId: answer.answerId, attemptId: event.attemptId, questionId: answer.questionId, text: answer.text }))
    await this.createGrades(event.examId, rows)
    return rows.length
  }

  /** GET /exams/{examId}/grading: the short-answer part of the overview. */
  async overviewCounts(examId: string, shortQuestionIds: string[]) {
    const [shortAnswerCount, grades, aiAvailable] = await Promise.all([
      this.sessions.listAnswers(examId, shortQuestionIds).then((answers) => answers.length),
      shortQuestionIds.length === 0 ? [] : this.prisma.answerGrade.findMany({
        where: { examId, questionId: { in: shortQuestionIds } },
        select: { aiStatus: true, confirmedAt: true },
      }),
      this.ai.health(),
    ])
    return {
      shortAnswerCount,
      reviewedShortAnswerCount: grades.filter((grade) => grade.confirmedAt !== null).length,
      pendingSuggestionCount: grades.filter((grade) => grade.aiStatus === 'pending').length,
      failedSuggestionCount: grades.filter((grade) => grade.aiStatus === 'failed').length,
      aiAvailable,
    }
  }

  /** GET /exams/{examId}/grading/short-answers: the review queue, low confidence first. */
  async listShortAnswers(examId: string, query: ShortAnswerQueueQueryDto): Promise<ShortAnswerQueueResponse> {
    const exam = await this.data.examHeader(examId)
    const shortRows = (await this.data.examQuestions(examId)).filter(isShortRow)
    if (query.questionId && !shortRows.some((row) => row.questionId === query.questionId)) {
      throw notFound('Short-answer question not found in this exam.')
    }
    const questions = new Map(shortRows.map((row) => [row.questionId, row]))
    const [grades, aiAvailable] = await Promise.all([this.loadQueueGrades(examId, shortRows), this.ai.health()])

    const scoped = grades.filter((grade) => !query.questionId || grade.questionId === query.questionId)
    const filtered = scoped.filter((grade) =>
      query.status === 'to_review' ? grade.confirmedAt === null : query.status === 'reviewed' ? grade.confirmedAt !== null : true)
    const ordered = sortQueue(filtered, questions)
    const page = ordered.slice(query.offset, query.offset + query.limit)
    const names = await this.studentNames(page.map((grade) => grade.attemptId))

    return {
      exam,
      aiAvailable,
      total: filtered.length,
      shortAnswerCount: grades.length,
      reviewedCount: grades.filter((grade) => grade.confirmedAt !== null).length,
      items: page.map((grade): ShortAnswerQueueItem => {
        const question = questions.get(grade.questionId)!
        const confidence = num(grade.aiConfidence)
        return {
          answerId: grade.answerId,
          questionId: grade.questionId,
          questionNumber: question.number,
          student: names.get(grade.attemptId) ?? unknownStudent(),
          maxScore: question.question.points,
          aiStatus: grade.aiStatus ?? 'pending',
          aiScore: num(grade.aiScore),
          aiConfidence: confidence,
          lowConfidence: grade.aiStatus === 'ready' && confidence !== null && confidence < LOW_CONFIDENCE_THRESHOLD,
          finalScore: num(grade.finalScore),
          confirmedAt: grade.confirmedAt?.toISOString() ?? null,
        }
      }),
    }
  }

  /** GET /answers/{answerId}/grading */
  async getAnswerGrading(answerId: string, userId: string): Promise<ShortAnswerGradingResponse> {
    return this.toResponse(await this.loadOwnedShortAnswer(answerId, userId, { write: false }))
  }

  /** POST /answers/{answerId}/suggestion (JSON): queue a new suggestion; the page polls until it is ready. */
  async requestSuggestion(answerId: string, userId: string): Promise<ShortAnswerGradingResponse> {
    const owned = await this.prepareSuggestion(answerId, userId)
    const { count } = await this.prisma.answerGrade.updateMany({
      where: { answerId, aiStatus: { not: 'pending' } },
      data: { aiStatus: 'pending', aiScore: null, aiReason: null, aiConfidence: null },
    })
    if (count === 0) throw suggestionBusy()
    await this.enqueue([answerId])
    return this.toResponse({ ...owned, grade: { ...owned.grade, aiStatus: 'pending', aiScore: null, aiReason: null, aiConfidence: null } })
  }

  /**
   * POST /answers/{answerId}/suggestion with `Accept: text/event-stream`. Every check runs before this returns,
   * so a refusal is a normal HTTP error. The stream then sends the reason piece by piece and saves the result.
   */
  async startSuggestionStream(
    answerId: string,
    userId: string,
    signal: AbortSignal,
  ): Promise<AsyncGenerator<SuggestionStreamEvent>> {
    // A stream may take over a suggestion still in the queue: the teacher is watching this one. Whichever ends
    // first is saved; the stream saves last (not only-if-pending), so the reason the teacher saw is the one kept.
    const owned = await this.prepareSuggestion(answerId, userId, { allowPending: true })
    const input = toScoreInput(owned.question.question, owned.answer.text)
    if (!input) throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'This question has no reference answer: grade it by hand.')
    if (!(await this.ai.health())) throw aiUnavailable()
    const lock = `ai:stream:${answerId}`
    if ((await this.redis.set(lock, userId, { NX: true, EX: STREAM_LOCK_SECONDS })) !== 'OK') throw suggestionBusy()
    return this.streamSuggestion(owned, input, lock, signal)
  }

  /** PUT /answers/{answerId}/final-grade: the teacher accepts the suggestion or sets their own score. */
  async setFinalGrade(answerId: string, dto: SetFinalGradeDto, userId: string): Promise<ShortAnswerGradingResponse> {
    const owned = await this.loadOwnedShortAnswer(answerId, userId, { write: true })
    const points = owned.question.question.points
    if (dto.score > points) throw invalid('score', `The score must be between 0 and ${points}.`)

    const comment = dto.comment ?? null
    const confirmedAt = new Date()
    await this.prisma.$transaction(async (tx) => {
      const locked = await this.exams.lockForSession(tx, owned.exam.id)
      if (!locked || locked.ownerId !== userId) throw notFound('Answer not found.')
      await this.organizations.assertPublicationAccess(tx, locked.organizationId, userId)
      assertGradable(locked.status)
      const previous = await tx.answerGrade.findUnique({ where: { answerId }, select: gradeSelect })
      if (!previous) throw notFound('Answer not found.')
      const aiScore = num(previous.aiScore)
      await tx.answerGrade.update({
        where: { answerId },
        data: { finalScore: dto.score, comment, confirmedById: userId, confirmedAt },
      })
      // Grade history comes from the audit log (G3).
      await this.audit.record(tx, {
        action: 'grading.short_answer_confirmed',
        actorId: userId,
        targetType: 'answer',
        targetId: answerId,
        organizationId: owned.exam.organizationId,
        details: {
          examId: owned.exam.id,
          questionId: owned.question.questionId,
          previousFinalScore: num(previous.finalScore),
          finalScore: dto.score,
          aiScore,
          acceptedSuggestion: previous.aiStatus === 'ready' && aiScore === dto.score,
        },
      })
      await this.data.reconcileReviewLocked(tx, locked)
    })
    this.events?.emit(SCORES_CHANGED, { examId: owned.exam.id } satisfies ScoresChanged)
    // No notification: students see scores only after results are published (US-38), see decision G9.
    const saved = await this.prisma.answerGrade.findUnique({ where: { answerId }, select: gradeSelect })
    return this.toResponse({ ...owned, grade: saved ?? owned.grade })
  }

  /** Queue worker: asks the AI for one pending answer and saves the suggestion. Throwing makes the queue retry. */
  async runSuggestion(answerId: string, signal: AbortSignal): Promise<void> {
    const grade = await this.prisma.answerGrade.findUnique({ where: { answerId }, select: { aiStatus: true, examId: true, questionId: true } })
    if (!grade || grade.aiStatus !== 'pending') return
    const exam = await this.exams.getAccessInfo(grade.examId)
    if (!exam || !GRADABLE_STATUSES.includes(exam.status)) {
      await this.markFailed(answerId, REASON_NOT_GRADABLE, true)
      return
    }
    const [answer, question] = await Promise.all([
      this.sessions.getSubmittedAnswer(answerId),
      this.data.examQuestion(grade.examId, grade.questionId),
    ])
    const input = question && answer ? toScoreInput(question.question, answer.text) : null
    if (!question || !input) {
      await this.markFailed(answerId, REASON_MANUAL, true)
      return
    }
    const result = await this.ai.scoreShort(input, signal)
    await this.saveSuggestion(answerId, result, question.question.points, true)
  }

  // ---- internals ----

  private async prepareSuggestion(
    answerId: string,
    userId: string,
    { allowPending = false }: { allowPending?: boolean } = {},
  ): Promise<OwnedShortAnswer> {
    const owned = await this.loadOwnedShortAnswer(answerId, userId, { write: true })
    if (isManualOnly(owned.grade)) throw aiRefused()
    if (owned.grade.aiStatus === 'pending' && !allowPending) throw suggestionBusy()
    await this.checkRateLimit(userId)
    return owned
  }

  private async *streamSuggestion(
    owned: OwnedShortAnswer,
    input: ShortScoreInput,
    lock: string,
    signal: AbortSignal,
  ): AsyncGenerator<SuggestionStreamEvent> {
    const answerId = owned.answer.id
    try {
      for await (const event of this.ai.streamShortScore(input, signal)) {
        if (event.event === 'delta') {
          yield { event: 'delta', data: { text: event.text } }
          continue
        }
        await this.saveSuggestion(answerId, event.result, owned.question.question.points, false)
        yield { event: 'done', data: await this.getAnswerGrading(answerId, owned.exam.ownerId) }
        return
      }
    } catch (error) {
      if (signal.aborted) return // The teacher left: keep the previous suggestion.
      const reason = failureReason(error)
      await this.markFailed(answerId, reason, false)
      const code = isRefusal(error) ? 'AI_REFUSED' : 'AI_UNAVAILABLE'
      yield { event: 'error', data: { code, message: reason } }
    } finally {
      await this.redis.del(lock).catch(() => undefined)
    }
  }

  /**
   * The answer, its exam and its frozen question, after the same checks as ExamOwnerGuard (the path has an
   * answer id, not an exam id): 404 for an unknown answer, another teacher's exam or a non-short question,
   * 409 ORGANIZATION_SUSPENDED on a write in a suspended organization.
   */
  private async loadOwnedShortAnswer(answerId: string, userId: string, { write }: { write: boolean }): Promise<OwnedShortAnswer> {
    const answer = await this.sessions.getSubmittedAnswer(answerId)
    if (!answer) throw notFound('Answer not found.')
    const exam = await this.exams.getAccessInfo(answer.examId)
    if (!exam || exam.ownerId !== userId) throw notFound('Answer not found.')
    if (!(await this.organizations.getMembership(exam.organizationId, userId))) throw notFound('Answer not found.')
    if (write) await this.organizations.requireWritable(exam.organizationId)

    const question = await this.data.examQuestion(exam.id, answer.questionId)
    if (!question || question.question.type !== 'short') throw notFound('Answer not found.')
    if (write) assertGradable(exam.status)

    let grade = await this.prisma.answerGrade.findUnique({ where: { answerId }, select: gradeSelect })
    if (!grade) {
      // Submitted before US-35 shipped, or the submit event was lost.
      await this.createGrades(exam.id, [{ answerId, attemptId: answer.attemptId, questionId: answer.questionId, text: answer.text }])
      grade = await this.prisma.answerGrade.findUnique({ where: { answerId }, select: gradeSelect })
      if (!grade && write) throw notFound('Answer not found.')
      // Historical answers stay readable without creating a grade after grading has closed.
      grade ??= {
        answerId, attemptId: answer.attemptId, examId: exam.id, questionId: answer.questionId,
        aiStatus: 'failed', aiScore: null, aiReason: REASON_NOT_GRADABLE, aiConfidence: null,
        finalScore: null, comment: null, confirmedById: null, confirmedAt: null,
      }
    }
    return {
      exam,
      question,
      answer: { id: answer.id, attemptId: answer.attemptId, text: answer.text, studentId: answer.studentId },
      grade,
    }
  }

  /** Every short-answer grade of the exam, creating any that is missing (and queuing pending ones again). */
  private async loadQueueGrades(examId: string, shortRows: ExamQuestionRow[]): Promise<GradeRecord[]> {
    if (shortRows.length === 0) return []
    const questionIds = shortRows.map((row) => row.questionId)
    const where = { examId, questionId: { in: questionIds } }
    let grades = await this.prisma.answerGrade.findMany({ where, select: gradeSelect })
    const answers = await this.sessions.listAnswers(examId, questionIds)
    const graded = new Set(grades.map((grade) => grade.answerId))
    const missing = answers.filter((answer) => !graded.has(answer.id))
    if (missing.length > 0) {
      await this.createGrades(examId, missing.map((answer) => ({
        answerId: answer.id, attemptId: answer.attemptId, questionId: answer.questionId, text: answer.text,
      })))
      grades = await this.prisma.answerGrade.findMany({ where, select: gradeSelect })
    }
    // enqueue() skips ids already waiting, so this only repairs jobs Redis lost.
    await this.enqueue(grades.filter((grade) => grade.aiStatus === 'pending').map((grade) => grade.answerId))
    return grades
  }

  private async createGrades(examId: string, rows: NewShortGrade[]): Promise<void> {
    if (rows.length === 0) return
    const eligible = await this.prisma.$transaction(async (tx) => {
      // Exam row first, like every attempt write, so grading never deadlocks with a save or a submit.
      const exam = await this.exams.lockForSession(tx, examId)
      if (!exam || !GRADABLE_STATUSES.includes(exam.status)) return false
      await tx.answerGrade.createMany({
        data: rows.map((row) => ({
          answerId: row.answerId,
          attemptId: row.attemptId,
          examId,
          questionId: row.questionId,
          ...(isBlank(row.text)
            ? { aiStatus: 'ready' as const, aiScore: 0, aiReason: REASON_BLANK, aiConfidence: 1 }
            : { aiStatus: 'pending' as const }),
        })),
        skipDuplicates: true,
      })
      return true
    })
    if (eligible) await this.enqueue(rows.filter((row) => !isBlank(row.text)).map((row) => row.answerId))
  }

  /** Never throws: a job Redis did not take is queued again at the next start or queue view. */
  private async enqueue(answerIds: string[]): Promise<void> {
    for (const answerId of answerIds) {
      try {
        await this.queue.enqueue(SHORT_SCORE_QUEUE, answerId)
      } catch (error) {
        this.logger.warn(`Could not queue the suggestion of answer ${answerId}: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }

  private async saveSuggestion(answerId: string, result: ShortScoreResult, points: number, onlyIfPending: boolean): Promise<void> {
    await this.prisma.answerGrade.updateMany({
      where: { answerId, ...(onlyIfPending && { aiStatus: 'pending' as const }) },
      data: {
        aiStatus: 'ready',
        aiScore: roundScore(Math.min(points, Math.max(0, result.suggestedScore))),
        aiReason: result.reason.trim().slice(0, 500),
        aiConfidence: Math.round(result.confidence * 100) / 100,
      },
    })
  }

  private async markFailed(answerId: string, reason: string, onlyIfPending: boolean): Promise<void> {
    await this.prisma.answerGrade.updateMany({
      where: { answerId, ...(onlyIfPending && { aiStatus: 'pending' as const }) },
      data: { aiStatus: 'failed', aiScore: null, aiReason: reason, aiConfidence: null },
    })
  }

  /** At most SUGGESTIONS_PER_MINUTE manual requests per teacher. */
  private async checkRateLimit(userId: string): Promise<void> {
    await checkAiRateLimit(this.redis, 'suggestion', userId, SUGGESTIONS_PER_MINUTE)
  }

  private async studentNames(attemptIds: string[]): Promise<Map<string, GradingStudent>> {
    if (attemptIds.length === 0) return new Map()
    const studentOf = await this.sessions.getStudentIds(attemptIds)
    const users = new Map((await this.users.getSummaries([...new Set(studentOf.values())])).map((user) => [user.id, user]))
    return new Map([...studentOf].map(([attemptId, studentId]) => [
      attemptId,
      { id: studentId, name: users.get(studentId)?.name ?? 'Deleted student' },
    ]))
  }

  private async toResponse(owned: OwnedShortAnswer): Promise<ShortAnswerGradingResponse> {
    const { exam, question, answer, grade } = owned
    const [header, people, aiAvailable] = await Promise.all([
      this.data.examHeader(exam.id),
      this.users.getSummaries([...new Set([answer.studentId, ...(grade.confirmedById ? [grade.confirmedById] : [])])]),
      this.ai.health(),
    ])
    const name = (id: string, fallback: string) => people.find((user) => user.id === id)?.name ?? fallback
    return {
      answerId: answer.id,
      exam: header,
      question: {
        id: question.questionId,
        number: question.number,
        text: question.question.text,
        referenceAnswer: question.question.referenceAnswer,
        gradingNotes: question.question.gradingNotes,
        points: question.question.points,
      },
      student: { id: answer.studentId, name: name(answer.studentId, 'Deleted student') },
      answerText: answer.text ?? '',
      suggestion: {
        status: grade.aiStatus ?? 'pending',
        score: grade.aiStatus === 'ready' ? num(grade.aiScore) : null,
        reason: grade.aiReason,
        confidence: grade.aiStatus === 'ready' ? num(grade.aiConfidence) : null,
      },
      finalScore: num(grade.finalScore),
      comment: grade.comment,
      confirmedBy: grade.confirmedById ? { id: grade.confirmedById, name: name(grade.confirmedById, 'Deleted user') } : null,
      confirmedAt: grade.confirmedAt?.toISOString() ?? null,
      aiAvailable,
      // The same rules prepareSuggestion enforces, so the page never asks for a suggestion it would be refused.
      canRequestSuggestion: GRADABLE_STATUSES.includes(exam.status) && !isManualOnly(grade),
    }
  }
}

function toScoreInput(question: FrozenQuestion, text: string | null): ShortScoreInput | null {
  if (question.type !== 'short' || !question.referenceAnswer) return null
  return {
    question: question.text,
    referenceAnswer: question.referenceAnswer,
    studentAnswer: text ?? '',
    gradingNotes: question.gradingNotes,
    maxScore: question.points,
  }
}

/** Not yet confirmed first; then the least confident suggestion (checked first, features.md); then exam order. */
function sortQueue(grades: GradeRecord[], questions: Map<string, ExamQuestionRow>): GradeRecord[] {
  const confidenceRank = (grade: GradeRecord) =>
    grade.aiStatus === 'ready' ? (num(grade.aiConfidence) ?? 0) : grade.aiStatus === 'failed' ? -1 : 2
  return [...grades].sort((a, b) =>
    Number(a.confirmedAt !== null) - Number(b.confirmedAt !== null) ||
    confidenceRank(a) - confidenceRank(b) ||
    (questions.get(a.questionId)?.number ?? 0) - (questions.get(b.questionId)?.number ?? 0) ||
    a.answerId.localeCompare(b.answerId))
}

function isRefusal(error: unknown): boolean {
  return error instanceof AiServiceError && error.kind === 'refused'
}

function failureReason(error: unknown): string {
  return isRefusal(error) ? REASON_MANUAL : REASON_UNAVAILABLE
}

/** The AI refused this answer, or it has no reference answer: asking again cannot help (G9). */
function isManualOnly(grade: GradeRecord): boolean {
  return grade.aiStatus === 'failed' && grade.aiReason === REASON_MANUAL
}

function unknownStudent(): GradingStudent {
  return { id: '', name: 'Deleted student' }
}

const suggestionBusy = () =>
  new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'A suggestion for this answer is already being prepared.')
const aiRefused = () =>
  new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'AI_REFUSED', REASON_MANUAL)
const aiUnavailable = () =>
  new AppError(HttpStatus.SERVICE_UNAVAILABLE, 'AI_UNAVAILABLE', 'The AI is unavailable. Grade by hand or try again later.')
