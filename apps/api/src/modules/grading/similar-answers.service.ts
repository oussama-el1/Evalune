// Owner: Member 3
import { randomUUID } from 'node:crypto'
import { HttpStatus, Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common'
import {
  SIMILARITY_THRESHOLD,
  type AttemptSimilarityItem,
  type ExamStatus,
  type GradingStudent,
  type SimilarAnswerPair,
  type SimilarAnswersResponse,
  type SimilarityCheckState,
  type SimilarityStatus,
} from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { REDIS_CLIENT, type RedisClient } from '../../redis/redis.constants'
import { AuditService } from '../access-control/audit.service'
import { AiClientService, AiServiceError, type SimilarityAnswerInput } from '../ai-client/ai-client.service'
import { AiJobQueue } from '../ai-client/ai-job-queue'
import { ExamSessionsService, type SubmittedAnswer } from '../exam-sessions/exam-sessions.service'
import { ExamsService, type ExamAccessInfo } from '../exams/exams.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { UsersService } from '../users/users.service'
import type { SimilarAnswersQueryDto } from './dto/similar-answers-query.dto'
import type { SimilarityDecisionDto } from './dto/similarity-decision.dto'
import { GradingDataService, isShortRow, notFound, type ExamQuestionRow } from './grading-data'

/** The Redis queue of similarity checks (ai-client). A job is an exam id, so one check per exam at a time. */
export const SIMILARITY_QUEUE = 'similarity'
/**
 * A check makes one AI call per question (more for big classes), each up to 90 s. A try that takes longer is
 * stopped and retried; saved pairs are kept, so a retry only redoes the work. 3 tries, 10 s then 60 s apart (G10).
 */
const QUEUE_OPTIONS = { timeoutMs: 15 * 60_000, maxAttempts: 3, backoffMs: [10_000, 60_000] }
/** Students' answers are compared after the exam, during review; never while it runs or once results are out (G10). */
export const SIMILARITY_STATUSES: readonly ExamStatus[] = ['closed', 'in_review']
/** How long the "last check" record is kept. The pairs themselves are in Postgres. */
const CHECK_STATE_SECONDS = 60 * 60 * 24 * 30

/** The AI service takes 2 to 100 answers and 50,000 characters per call (ai-service.md). Two blocks fit in one call. */
const BLOCK_MAX_ANSWERS = 50
const BLOCK_MAX_CHARS = 25_000
/** One answer text at most (the AI service's limit). Longer answers are compared on their beginning. */
const ANSWER_MAX_CHARS = 10_000

const REASON_UNAVAILABLE = 'The AI was unavailable. Nothing is lost: try again later.'
const REASON_REFUSED = 'The AI service refused these answers. Compare them by hand.'
const REASON_NOT_CHECKABLE = 'The exam is no longer Closed or In review.'

const checkKey = (examId: string) => `similarity:check:${examId}`

const pairSelect = {
  id: true,
  examId: true,
  questionId: true,
  answerAId: true,
  answerBId: true,
  score: true,
  status: true,
  decidedAt: true,
} as const

interface PairRecord {
  id: string
  examId: string
  questionId: string
  answerAId: string
  answerBId: string
  score: Prisma.Decimal
  status: SimilarityStatus
  decidedAt: Date | null
}

interface OwnedPair {
  exam: ExamAccessInfo
  pair: PairRecord
}

interface AnswerText {
  id: string
  text: string
}

/** The best score found for one pair of answers, with ids sorted (G5: answerAId < answerBId). */
interface FoundPair {
  questionId: string
  answerAId: string
  answerBId: string
  score: number
}

/**
 * US-36: the AI compares the short answers of one question between students; the exam owner sees the pairs
 * side by side and dismisses them (false positive) or escalates them to an integrity case (S5).
 * Nothing that identifies a student leaves the API: only answer texts, under ids made for each call (G7).
 */
@Injectable()
export class SimilarAnswersService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SimilarAnswersService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly data: GradingDataService,
    private readonly exams: ExamsService,
    private readonly sessions: ExamSessionsService,
    private readonly organizations: OrganizationsService,
    private readonly users: UsersService,
    private readonly ai: AiClientService,
    private readonly queue: AiJobQueue,
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
  ) {}

  /** Starts the worker. A check left half-done by a restart is recovered by AiJobQueue itself. */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.queue.process(SIMILARITY_QUEUE, {
        run: (examId, signal) => this.runCheck(examId, signal),
        onGiveUp: (examId, error) => this.finishCheck(examId, { status: 'failed', reason: failureReason(error) }),
      }, QUEUE_OPTIONS)
    } catch (error) {
      this.logger.error(`The similarity worker did not start: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /** GET /exams/{examId}/similar-answers */
  async listPairs(examId: string, query: Pick<SimilarAnswersQueryDto, 'status'>): Promise<SimilarAnswersResponse> {
    const [{ exam }, questions, rows, check, aiAvailable] = await Promise.all([
      this.data.examSummary(examId),
      this.data.examQuestions(examId),
      this.prisma.similarityPair.findMany({ where: { examId }, select: pairSelect }),
      this.readCheck(examId),
      this.ai.health(),
    ])
    const counts: Record<SimilarityStatus, number> = { open: 0, dismissed: 0, escalated: 0 }
    for (const row of rows) counts[row.status]++
    const shown = rows.filter((row) => query.status === 'all' || row.status === query.status)
    return {
      exam,
      aiAvailable,
      canCheck: SIMILARITY_STATUSES.includes(exam.status),
      check,
      shortAnswerQuestionCount: questions.filter(isShortRow).length,
      counts,
      pairs: await this.toPairs(shown, questions),
    }
  }

  /** GET /exams/{examId}/grading: pairs still waiting for a decision. */
  countOpen(examId: string): Promise<number> {
    return this.prisma.similarityPair.count({ where: { examId, status: 'open' } })
  }

  /**
   * POST /exams/{examId}/similar-answers/check: queues a check of every short question. Pressing it again
   * while a check runs changes nothing. ExamOwnerGuard already refused other teachers and suspended organizations.
   */
  async requestCheck(exam: ExamAccessInfo, actorId: string): Promise<SimilarAnswersResponse> {
    assertCheckable(exam.status)
    const previous = await this.readCheck(exam.id)
    if (previous.status !== 'running') {
      // Written before the job is queued, so a fast worker's "done" is never overwritten by "running".
      await this.writeCheck(exam.id, {
        status: 'running',
        requestedAt: new Date().toISOString(),
        finishedAt: null,
        reason: null,
        pairCount: previous.pairCount,
      })
    }
    const queued = await this.queue.enqueue(SIMILARITY_QUEUE, exam.id)
    if (queued) {
      await this.audit.record(null, {
        action: 'grading.similarity_checked',
        actorId,
        targetType: 'exam',
        targetId: exam.id,
        organizationId: exam.organizationId,
        details: { threshold: SIMILARITY_THRESHOLD },
      })
    }
    return this.listPairs(exam.id, { status: 'open' })
  }

  /**
   * `exam.closed` (Member 2, not emitted yet): checks the exam without a teacher. Never throws into the emitter.
   * TODO(Member 2): nothing emits `exam.closed` yet; see GradingListener.
   */
  async checkOnClose(examId: string): Promise<void> {
    const exam = await this.exams.getAccessInfo(examId)
    if (!exam || !SIMILARITY_STATUSES.includes(exam.status)) return
    const previous = await this.readCheck(examId)
    if (previous.status === 'running') return
    await this.writeCheck(examId, { ...previous, status: 'running', requestedAt: new Date().toISOString(), finishedAt: null, reason: null })
    await this.queue.enqueue(SIMILARITY_QUEUE, examId)
  }

  /**
   * Queue worker: compares every short question's submitted answers and saves the pairs at or above the
   * threshold. Throwing makes the queue retry; pairs saved before the failure stay.
   */
  async runCheck(examId: string, signal: AbortSignal): Promise<void> {
    const exam = await this.exams.getAccessInfo(examId)
    if (!exam || !SIMILARITY_STATUSES.includes(exam.status)) {
      await this.finishCheck(examId, { status: 'failed', reason: REASON_NOT_CHECKABLE })
      return
    }
    const shortRows = (await this.data.examQuestions(examId)).filter(isShortRow)
    const answers = await this.sessions.listAnswers(examId, shortRows.map((row) => row.questionId))

    const found: FoundPair[] = []
    for (const row of shortRows) {
      const texts = answers.flatMap((answer): AnswerText[] => {
        const text = answer.text?.trim() ?? ''
        return answer.questionId === row.questionId && text !== '' ? [{ id: answer.id, text: text.slice(0, ANSWER_MAX_CHARS) }] : []
      })
      if (texts.length < 2) continue
      found.push(...await this.compareQuestion(row.questionId, texts, signal))
    }
    await this.savePairs(examId, found)
    await this.finishCheck(examId, { status: 'done', pairCount: found.length })
  }

  /**
   * POST /similarity-pairs/{pairId}/dismiss: a false positive. Only an open pair can be dismissed; a dismissed
   * pair can still be escalated later (G10).
   */
  async dismiss(pairId: string, dto: SimilarityDecisionDto, actorId: string): Promise<SimilarAnswerPair> {
    const { exam, pair } = await this.loadOwnedPair(pairId, actorId)
    assertDecidable(exam.status)
    if (pair.status !== 'open') throw conflict(`This pair is already ${pair.status}.`)

    await this.prisma.$transaction(async (tx) => {
      // Only if still open: two clicks or two tabs can't both decide it.
      const { count } = await tx.similarityPair.updateMany({
        where: { id: pair.id, status: 'open' },
        data: { status: 'dismissed', decidedAt: new Date() },
      })
      if (count === 0) throw conflict('This pair was decided meanwhile.')
      await this.audit.record(tx, {
        action: 'grading.similarity_dismissed',
        actorId,
        targetType: 'similarity_pair',
        targetId: pair.id,
        organizationId: exam.organizationId,
        details: { examId: exam.id, questionId: pair.questionId, score: pair.score.toNumber(), reason: dto.reason ?? null },
      })
    })
    return this.loadPair(pair.id)
  }

  /**
   * POST /similarity-pairs/{pairId}/escalate: opens an integrity case for Member 4's review (S5, US-37).
   * Every check is real; the last step waits for IntegrityService.openCase, so this answers 501 until then.
   */
  async escalate(pairId: string, dto: SimilarityDecisionDto, actorId: string): Promise<SimilarAnswerPair> {
    const { exam, pair } = await this.loadOwnedPair(pairId, actorId)
    assertDecidable(exam.status)
    if (pair.status === 'escalated') throw conflict('This pair is already escalated.')

    // TODO(Member 4, S5): IntegrityCase rows belong to the integrity module, so Grading may not write them.
    // When IntegrityService.openCase(tx, { attemptId, source, similarityPairId }) exists (docs/architecture.md):
    //   1. add IntegrityModule to grading.module.ts imports and `private readonly integrity: IntegrityService` here;
    //   2. replace the throw below with:
    //   const answers = await this.prisma.answer.findMany({
    //     where: { id: { in: [pair.answerAId, pair.answerBId] } },
    //     select: { attemptId: true },
    //   })
    //   await this.prisma.$transaction(async (tx) => {
    //     const { count } = await tx.similarityPair.updateMany({
    //       where: { id: pair.id, status: { in: ['open', 'dismissed'] } },
    //       data: { status: 'escalated', decidedAt: new Date() },
    //     })
    //     if (count === 0) throw conflict('This pair was decided meanwhile.')
    //     // A pair involves two students but IntegrityCase.similarityPairId is unique: see README §10 "Member 4".
    //     // With one case per student (unique dropped), call openCase once per attempt:
    //     for (const { attemptId } of answers) {
    //       await this.integrity.openCase(tx, { attemptId, source: 'similarity', similarityPairId: pair.id })
    //     }
    //     await this.audit.record(tx, {
    //       action: 'grading.similarity_escalated',
    //       actorId,
    //       targetType: 'similarity_pair',
    //       targetId: pair.id,
    //       organizationId: exam.organizationId,
    //       details: { examId: exam.id, questionId: pair.questionId, score: pair.score.toNumber(), reason: dto.reason ?? null },
    //     })
    //   })
    //   return this.loadPair(pair.id)
    void dto
    throw new AppError(
      HttpStatus.NOT_IMPLEMENTED,
      'NOT_IMPLEMENTED',
      'Escalating to an integrity review is not available yet. The pair stays open.',
    )
  }

  /**
   * For Member 4's integrity report (US-37, architecture.md): every pair that involves this attempt, seen from
   * its side, highest score first. Exposed through GradingService.listSimilarityForAttempt.
   */
  async listForAttempt(attemptId: string): Promise<AttemptSimilarityItem[]> {
    // TODO(Member 2, C7): no ExamSessionsService method gives an attempt's answer ids yet (e.g. listAnswerIds(attemptId)).
    // Until it exists this one read of Member 2's table stays here.
    const own = await this.prisma.answer.findMany({ where: { attemptId }, select: { id: true } })
    const ownIds = own.map((answer) => answer.id)
    if (ownIds.length === 0) return []
    const rows = await this.prisma.similarityPair.findMany({
      where: { OR: [{ answerAId: { in: ownIds } }, { answerBId: { in: ownIds } }] },
      select: pairSelect,
    })
    if (rows.length === 0) return []

    const ownSet = new Set(ownIds)
    const otherIds = rows.map((row) => (ownSet.has(row.answerAId) ? row.answerBId : row.answerAId))
    const examId = rows[0]!.examId
    const [others, questions] = await Promise.all([
      this.answersById(examId, rows, otherIds),
      this.data.examQuestions(examId),
    ])
    const attemptOf = new Map([...others.values()].map((answer) => [answer.id, answer.attemptId]))
    const students = await this.studentsOf([...attemptOf.values()])
    const numberOf = new Map(questions.map((row) => [row.questionId, row.number]))

    return sortByScore(rows).map((row) => {
      const ownAnswerId = ownSet.has(row.answerAId) ? row.answerAId : row.answerBId
      const otherAnswerId = ownAnswerId === row.answerAId ? row.answerBId : row.answerAId
      const otherAttemptId = attemptOf.get(otherAnswerId) ?? ''
      return {
        pairId: row.id,
        examId: row.examId,
        questionId: row.questionId,
        questionNumber: numberOf.get(row.questionId) ?? 0,
        score: row.score.toNumber(),
        status: row.status,
        decidedAt: row.decidedAt?.toISOString() ?? null,
        ownAnswerId,
        otherAnswerId,
        otherAttemptId,
        otherStudent: students.get(otherAttemptId)?.student ?? deletedStudent(),
      }
    })
  }

  // ---- internals ----

  /**
   * Compares one question's answers. Up to one block (50 answers, 25,000 characters) goes in one call;
   * with more blocks, every two blocks go together, so every two answers meet in at least one call.
   * The best score of each pair is kept.
   */
  private async compareQuestion(questionId: string, texts: AnswerText[], signal: AbortSignal): Promise<FoundPair[]> {
    const blocks = splitBlocks(texts)
    const calls = blocks.length === 1 ? [blocks[0]!] : blocks.flatMap((first, i) => blocks.slice(i + 1).map((second) => [...first, ...second]))
    const best = new Map<string, FoundPair>()
    for (const call of calls) {
      // G7: the AI sees answer texts under ids made for this call; never our ids, names or accounts.
      const realIdOf = new Map<string, string>()
      const input: SimilarityAnswerInput[] = call.map((answer) => {
        const randomId = randomUUID()
        realIdOf.set(randomId, answer.id)
        return { answerId: randomId, text: answer.text }
      })
      const pairs = await this.ai.similarity(randomUUID(), input, SIMILARITY_THRESHOLD, signal)
      for (const pair of pairs) {
        const first = realIdOf.get(pair.answerAId)
        const second = realIdOf.get(pair.answerBId)
        if (!first || !second || first === second || pair.score < SIMILARITY_THRESHOLD) continue
        const [answerAId, answerBId] = first < second ? [first, second] : [second, first]
        const key = `${answerAId}:${answerBId}`
        const score = Math.round(pair.score * 1000) / 1000
        if ((best.get(key)?.score ?? -1) < score) best.set(key, { questionId, answerAId, answerBId, score })
      }
    }
    return [...best.values()]
  }

  /**
   * New pairs are created open. An open pair gets the new score; a dismissed or escalated pair is never
   * changed again, so a second check doesn't undo a teacher's decision (G10).
   */
  private async savePairs(examId: string, found: FoundPair[]): Promise<void> {
    if (found.length === 0) return
    await this.prisma.similarityPair.createMany({
      data: found.map((pair) => ({ examId, ...pair })),
      skipDuplicates: true,
    })
    for (const pair of found) {
      await this.prisma.similarityPair.updateMany({
        where: { answerAId: pair.answerAId, answerBId: pair.answerBId, status: 'open' },
        data: { score: pair.score },
      })
    }
  }

  /**
   * The pair and its exam, after the same checks as ExamOwnerGuard (the path has a pair id, not an exam id):
   * 404 for an unknown pair or another teacher's exam, 409 ORGANIZATION_SUSPENDED in a suspended organization.
   */
  private async loadOwnedPair(pairId: string, userId: string): Promise<OwnedPair> {
    const pair = await this.prisma.similarityPair.findUnique({ where: { id: pairId }, select: pairSelect })
    if (!pair) throw notFound('Pair not found.')
    const exam = await this.exams.getAccessInfo(pair.examId)
    if (!exam || exam.ownerId !== userId) throw notFound('Pair not found.')
    if (!(await this.organizations.getMembership(exam.organizationId, userId))) throw notFound('Pair not found.')
    await this.organizations.requireWritable(exam.organizationId)
    return { exam, pair }
  }

  private async loadPair(pairId: string): Promise<SimilarAnswerPair> {
    const pair = await this.prisma.similarityPair.findUnique({ where: { id: pairId }, select: pairSelect })
    if (!pair) throw notFound('Pair not found.')
    const [view] = await this.toPairs([pair], await this.data.examQuestions(pair.examId))
    return view!
  }

  /** Both sides of each pair: the student's name, when they submitted, and the answer text. */
  private async toPairs(rows: PairRecord[], questions: ExamQuestionRow[]): Promise<SimilarAnswerPair[]> {
    if (rows.length === 0) return []
    // Every caller passes the pairs of one exam.
    const answerOf = await this.answersById(rows[0]!.examId, rows, rows.flatMap((row) => [row.answerAId, row.answerBId]))
    const students = await this.studentsOf([...answerOf.values()].map((answer) => answer.attemptId))
    const questionOf = new Map(questions.map((row) => [row.questionId, row]))

    const side = (answerId: string) => {
      const answer = answerOf.get(answerId)
      const attempt = answer ? students.get(answer.attemptId) : undefined
      return {
        answerId,
        attemptId: answer?.attemptId ?? '',
        student: attempt?.student ?? deletedStudent(),
        submittedAt: attempt?.submittedAt?.toISOString() ?? null,
        text: answer?.text ?? '',
      }
    }
    return sortByScore(rows).map((row) => {
      const question = questionOf.get(row.questionId)
      return {
        id: row.id,
        examId: row.examId,
        questionId: row.questionId,
        questionNumber: question?.number ?? 0,
        questionText: question?.question.text ?? '',
        score: row.score.toNumber(),
        status: row.status,
        decidedAt: row.decidedAt?.toISOString() ?? null,
        answers: [side(row.answerAId), side(row.answerBId)],
      }
    })
  }

  /** The submitted answers with these ids, read through ExamSessionsService (pairs keep their question ids). */
  private async answersById(examId: string, rows: PairRecord[], answerIds: string[]): Promise<Map<string, SubmittedAnswer>> {
    const wanted = new Set(answerIds)
    const answers = await this.sessions.listAnswers(examId, [...new Set(rows.map((row) => row.questionId))])
    return new Map(answers.filter((answer) => wanted.has(answer.id)).map((answer) => [answer.id, answer]))
  }

  private async studentsOf(attemptIds: string[]): Promise<Map<string, { student: GradingStudent; submittedAt: Date | null }>> {
    if (attemptIds.length === 0) return new Map()
    // TODO(Member 2, C7): getStudentIds gives the student but not the submit time the page shows. When
    // ExamSessionsService gives both (e.g. getSubmittedAttempts(attemptIds) → { studentId, submittedAt }), use it.
    // Until then this one read of Member 2's table stays here.
    const attempts = await this.prisma.attempt.findMany({
      where: { id: { in: [...new Set(attemptIds)] } },
      select: { id: true, studentId: true, submittedAt: true },
    })
    const names = new Map((await this.users.getSummaries([...new Set(attempts.map((attempt) => attempt.studentId))]))
      .map((user) => [user.id, user.name]))
    return new Map(attempts.map((attempt) => [attempt.id, {
      student: { id: attempt.studentId, name: names.get(attempt.studentId) ?? 'Deleted student' },
      submittedAt: attempt.submittedAt ?? null,
    }]))
  }

  private async readCheck(examId: string): Promise<SimilarityCheckState> {
    const empty: SimilarityCheckState = { status: 'not_checked', requestedAt: null, finishedAt: null, reason: null, pairCount: null }
    try {
      const raw = await this.redis.get(checkKey(examId))
      return raw ? { ...empty, ...(JSON.parse(raw) as Partial<SimilarityCheckState>) } : empty
    } catch {
      return empty
    }
  }

  private async writeCheck(examId: string, state: SimilarityCheckState): Promise<void> {
    await this.redis.set(checkKey(examId), JSON.stringify(state), { EX: CHECK_STATE_SECONDS })
  }

  /** Never throws: used by the queue's onGiveUp. */
  private async finishCheck(
    examId: string,
    result: { status: 'done'; pairCount: number } | { status: 'failed'; reason: string },
  ): Promise<void> {
    try {
      const previous = await this.readCheck(examId)
      await this.writeCheck(examId, {
        status: result.status,
        requestedAt: previous.requestedAt,
        finishedAt: new Date().toISOString(),
        reason: result.status === 'failed' ? result.reason : null,
        pairCount: result.status === 'done' ? result.pairCount : previous.pairCount,
      })
    } catch (error) {
      this.logger.warn(`Could not save the similarity check of exam ${examId}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}

/** Splits answers in order into blocks of at most BLOCK_MAX_ANSWERS answers and BLOCK_MAX_CHARS characters. */
export function splitBlocks<T extends { text: string }>(answers: T[]): T[][] {
  const blocks: T[][] = []
  let current: T[] = []
  let chars = 0
  for (const answer of answers) {
    if (current.length > 0 && (current.length >= BLOCK_MAX_ANSWERS || chars + answer.text.length > BLOCK_MAX_CHARS)) {
      blocks.push(current)
      current = []
      chars = 0
    }
    current.push(answer)
    chars += answer.text.length
  }
  if (current.length > 0) blocks.push(current)
  return blocks
}

function sortByScore(rows: PairRecord[]): PairRecord[] {
  return [...rows].sort((a, b) => b.score.toNumber() - a.score.toNumber() || a.id.localeCompare(b.id))
}

function assertCheckable(status: ExamStatus): void {
  if (!SIMILARITY_STATUSES.includes(status)) {
    throw conflict('Similar answers can be checked only while the exam is Closed or In review.')
  }
}

function assertDecidable(status: ExamStatus): void {
  if (!SIMILARITY_STATUSES.includes(status)) {
    throw conflict('Pairs can be decided only while the exam is Closed or In review.')
  }
}

function failureReason(error: unknown): string {
  return error instanceof AiServiceError && error.kind === 'refused' ? REASON_REFUSED : REASON_UNAVAILABLE
}

function deletedStudent(): GradingStudent {
  return { id: '', name: 'Deleted student' }
}

const conflict = (message: string) => new AppError(HttpStatus.CONFLICT, 'CONFLICT', message)
