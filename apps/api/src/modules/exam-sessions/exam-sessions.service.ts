import { examEntryAvailability } from '../../common/exam-entry-window'
// Owner: Member 2
import { HttpStatus, Inject, Injectable } from '@nestjs/common'
import type { AcceptExamRulesResponse, AssignedQuestionResponse, AttemptGateState, PrepareAttemptResponse, RecoverAttemptHttpResponse, SaveAttemptAnswerResponse, SavedAttemptAnswerResponse, StartAttemptResponse, StudentExamAttempt } from '@evalune/contracts'
import { randomInt } from 'node:crypto'
import { AppError } from '../../common/errors/app-error'
import { Prisma, type AttemptStatus } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { ExamLifecycleService } from '../exams/exam-lifecycle.service'
import { ExamsService, type SessionExamInfo } from '../exams/exams.service'
import { FilesService } from '../files/files.service'
import { SystemGateReadService } from '../integrity/system-gate-read.service'
import { InvitationsService } from '../invitations/invitations.service'
import { LocationGateReadService } from '../location/location-gate-read.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { AttemptConnectionsGateway, type ExamConnectionProof } from './attempt-connections.gateway'
import { toStudentQuestion } from './student-question.mapper'
import { isValidShortAnswerText, SHORT_ANSWER_TEXT_ERROR, type SaveAttemptAnswerDto } from './dto/save-attempt-answer.dto'

const MINUTE_MS = 60_000

@Injectable()
export class ExamSessionsService {
  // Property injection preserves the existing service constructor used by older local fixtures.
  @Inject(FilesService)
  private readonly files!: FilesService

  @Inject(AttemptConnectionsGateway)
  private readonly connections!: AttemptConnectionsGateway

  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly lifecycle: ExamLifecycleService,
    private readonly organizations: OrganizationsService,
    private readonly invitations: InvitationsService,
    private readonly systemGate: SystemGateReadService,
    private readonly locationGate: LocationGateReadService,
    private readonly audit: AuditService,
  ) {}

  /** Personal Attempt summaries for the dashboard, without loading questions or answers. */
  async listStudentAttempts(studentId: string, examIds: string[], now?: Date): Promise<Map<string, StudentExamAttempt>> {
    if (examIds.length === 0) return new Map()
    const attempts = await this.prisma.attempt.findMany({
      where: { studentId, examId: { in: examIds } },
      select: { examId: true, id: true, status: true, endsAt: true },
    })
    if (attempts.length === 0) return new Map()
    const observed = now ?? await this.studentEntryTime()
    return new Map(attempts.map(({ examId, id, status, endsAt }) => [examId, {
      id, status, endsAt: endsAt?.toISOString() ?? null,
      deadlineReached: endsAt !== null && endsAt <= observed,
    }]))
  }

  async studentEntryTime(): Promise<Date> {
    const [{ now }] = await this.prisma.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
    return now
  }

  async prepare(examId: string, studentId: string): Promise<PrepareAttemptResponse> {
    return this.prisma.$transaction(async (tx) => {
      const exam = await this.exams.lockForSession(tx, examId)
      if (!exam || exam.archivedAt !== null) throw examNotFound()
      await this.organizations.assertActiveForAttempt(tx, exam.organizationId)
      await this.invitations.assertEligibleAndLock(tx, examId, studentId)
      await tx.attempt.createMany({ data: [{ examId, studentId, status: 'invited' }], skipDuplicates: true })
      // Initial Location checks lock the Attempt without taking the parent Exam lock.
      // Claim it before reading gate evidence so readiness cannot use a superseded result.
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM attempts WHERE exam_id = ${examId}::uuid AND student_id = ${studentId}::uuid FOR UPDATE
      `
      if (!locked) throw stateConflict('The Attempt could not be prepared.')
      const now = await databaseNow(tx)
      assertLobbyOpen(exam, now)
      const attempt = await tx.attempt.findUnique({
        where: { examId_studentId: { examId, studentId } },
        select: { id: true, status: true, admittedAt: true, rulesAcceptedAt: true },
      })
      if (!attempt) throw stateConflict('The Attempt could not be prepared.')
      const gates = await this.gates(tx, exam, attempt.id, attempt.admittedAt, attempt.rulesAcceptedAt)
      const status = await this.promoteReady(tx, exam, attempt.id, attempt.status, gates, studentId)
      return { attemptId: attempt.id, examId, status, gates,
        rulesAcceptedAt: attempt.rulesAcceptedAt?.toISOString() ?? null, serverTime: now.toISOString() }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted })
  }

  /** Record the student's own Exam-rules acknowledgment once, then refresh readiness. */
  async acceptRules(attemptId: string, studentId: string): Promise<AcceptExamRulesResponse> {
    const locator = await this.prisma.attempt.findFirst({
      where: { id: attemptId, studentId }, select: { examId: true },
    })
    if (!locator) throw attemptNotFound()
    return this.prisma.$transaction(async (tx) => {
      const exam = await this.exams.lockForSession(tx, locator.examId)
      if (!exam || exam.archivedAt !== null) throw attemptNotFound()
      await this.organizations.assertActiveForAttempt(tx, exam.organizationId)
      await this.invitations.assertEligibleAndLock(tx, exam.id, studentId)
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM attempts WHERE id = ${attemptId}::uuid AND student_id = ${studentId}::uuid FOR UPDATE
      `
      if (!locked) throw attemptNotFound()
      const attempt = await tx.attempt.findFirst({
        where: { id: attemptId, studentId, examId: exam.id },
        select: { id: true, status: true, submittedAt: true, startedAt: true,
          admittedAt: true, rulesAcceptedAt: true , student : { select : { name : true } } },
      })
      if (!attempt) throw attemptNotFound()
      if (attempt.submittedAt !== null || ['submitted', 'flagged', 'graded'].includes(attempt.status)) {
        throw stateConflict('Exam rules cannot be accepted after submission.')
      }
      const now = await databaseNow(tx)
      let rulesAcceptedAt = attempt.rulesAcceptedAt
      if (rulesAcceptedAt === null) {
        if ((attempt.status !== 'invited' && attempt.status !== 'ready') || attempt.startedAt !== null) {
          throw stateConflict('Exam rules must be accepted before starting.')
        }
        assertLobbyOpen(exam, now)
        const { count } = await tx.attempt.updateMany({
          where: { id: attemptId, examId: exam.id, studentId, status: { in: ['invited', 'ready'] },
            startedAt: null, submittedAt: null, rulesAcceptedAt: null },
          data: { rulesAcceptedAt: now },
        })
        if (count !== 1) throw stateConflict('Attempt state changed. Reload and try again.')
        rulesAcceptedAt = now
        await this.audit.record(tx, {
          actorId: studentId, action: 'attempt.rules_accepted', targetType: 'attempt', targetId: attemptId,
          organizationId: exam.organizationId, details: { targetName : attempt?.student?.name ?? null },
        })
      }
      const gates = await this.gates(tx, exam, attemptId, attempt.admittedAt, rulesAcceptedAt)
      const status = await this.promoteReady(tx, exam, attemptId, attempt.status, gates, studentId)
      return { attemptId, examId: exam.id, status, gates,
        rulesAcceptedAt: rulesAcceptedAt.toISOString(), serverTime: now.toISOString() }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted })
  }

  async start(attemptId: string, studentId: string): Promise<StartAttemptResponse> {
    const locator = await this.prisma.attempt.findFirst({
      where: { id: attemptId, studentId }, select: { examId: true },
    })
    if (!locator) throw attemptNotFound()
    return this.prisma.$transaction(async (tx) => {
      const exam = await this.exams.lockForSession(tx, locator.examId)
      if (!exam || exam.archivedAt !== null) throw attemptNotFound()
      await this.organizations.assertActiveForAttempt(tx, exam.organizationId)
      await this.invitations.assertEligibleAndLock(tx, exam.id, studentId)
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM attempts WHERE id = ${attemptId}::uuid AND student_id = ${studentId}::uuid FOR UPDATE
      `
      if (!locked) throw attemptNotFound()
      const attempt = await tx.attempt.findFirst({
        where: { id: attemptId, studentId, examId: exam.id },
        select: { status: true, startedAt: true, endsAt: true, admittedAt: true,
          rulesAcceptedAt: true, extraSeconds: true , student : { select : { name : true } } },
      })
      if (!attempt) throw attemptNotFound()
      const now = await databaseNow(tx)
      const gates = await this.gates(tx, exam, attemptId, attempt.admittedAt, attempt.rulesAcceptedAt)
      if (!gates.ready) throw stateConflict('Complete the required checks and accept the Exam rules before starting.')
      if (attempt.startedAt !== null && attempt.endsAt !== null) {
        if (!['in_progress', 'disconnected'].includes(attempt.status) || now >= attempt.endsAt) {
          throw stateConflict('Attempt is no longer in progress.')
        }
        return startedResponse(attemptId, exam.id, attempt.status, attempt.startedAt, attempt.endsAt, now)
      }
      if (attempt.status !== 'invited' && attempt.status !== 'ready') throw stateConflict('Attempt is not ready to start.')
      assertStartWindow(exam, now)
      const selection = await this.exams.frozenSelection(tx, exam.id)
      if (selection.length === 0 || !Number.isInteger(exam.durationMinutes) || exam.durationMinutes === null
        || exam.durationMinutes < 1 || !Number.isInteger(attempt.extraSeconds) || attempt.extraSeconds < 0) {
        throw stateConflict('Published Exam content is incomplete.')
      }
      const chosen = chooseQuestions(selection, exam)
      const startedAt = await databaseNow(tx)
      assertStartWindow(exam, startedAt)
      const deadlineBase = exam.type === 'on_site' ? exam.windowStartsAt! : startedAt
      const endsAt = new Date(deadlineBase.getTime() + exam.durationMinutes * MINUTE_MS + attempt.extraSeconds * 1000)
      if (!Number.isFinite(endsAt.getTime()) || endsAt <= startedAt) {
        throw stateConflict('No authorized answering time remains for this Attempt.')
      }
      if (exam.status === 'published') await this.lifecycle.openDue(tx, exam.id, startedAt)
      await this.promoteReady(tx, exam, attemptId, attempt.status, gates, studentId)
      await tx.attemptQuestion.createMany({ data: chosen.map((question, position) => ({
        attemptId, examQuestionId: question.id, position,
        optionOrder: optionIds(question.frozen, exam.shuffleOptions),
      })) })
      const { count } = await tx.attempt.updateMany({
        where: { id: attemptId, studentId, examId: exam.id, status: 'ready', startedAt: null, endsAt: null },
        data: { status: 'in_progress', startedAt, endsAt },
      })
      if (count !== 1) throw stateConflict('Attempt state changed. Reload and try again.')
      await this.invitations.markStarted(exam.id, studentId, startedAt, tx)
      await this.audit.record(tx, {
        actorId: studentId, action: 'attempt.started', targetType: 'attempt', targetId: attemptId,
        organizationId: exam.organizationId, details: { questionCount: chosen.length, targetName : attempt?.student?.name ?? null },
      })
      return startedResponse(attemptId, exam.id, 'in_progress', startedAt, endsAt, startedAt)
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted })
  }

  /** A read of persisted state; the Exam start window does not bound an already-running Attempt. */
  async recover(attemptId: string, studentId: string, proof?: ExamConnectionProof): Promise<RecoverAttemptHttpResponse> {
    const locator = await this.prisma.attempt.findFirst({
      where: { id: attemptId, studentId }, select: { examId: true },
    })
    if (!locator) throw attemptNotFound()
    return this.prisma.$transaction(async (tx) => {
      const exam = await this.exams.lockForSession(tx, locator.examId)
      if (!exam || exam.archivedAt !== null) throw attemptNotFound()
      await this.organizations.assertActiveForAttempt(tx, exam.organizationId)
      await this.invitations.assertEligibleAndLock(tx, exam.id, studentId)
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM attempts WHERE id = ${attemptId}::uuid AND student_id = ${studentId}::uuid FOR UPDATE
      `
      if (!locked) throw attemptNotFound()
      const attempt = await tx.attempt.findFirst({
        where: { id: attemptId, examId: exam.id, studentId },
        select: { status: true, startedAt: true, endsAt: true, submittedAt: true,
          submitReason: true, lockReason: true, admittedAt: true },
      })
      if (!attempt) throw attemptNotFound()
      const now = await databaseNow(tx)
      const started = attempt.startedAt !== null && attempt.endsAt !== null
      if ((attempt.startedAt === null) !== (attempt.endsAt === null)
        || (started && ['invited', 'ready'].includes(attempt.status))
        || (!started && !['invited', 'ready'].includes(attempt.status))) {
        throw stateConflict('Attempt state is inconsistent.')
      }

      let questions: AssignedQuestionResponse[] = []
      let answers: SavedAttemptAnswerResponse[] = []
      let locationRecheckedAt: Date | null = null
      if (proof) this.connections.assertOwnership(attemptId, studentId, proof)
      if (started && proof) {
        const showQuestions = ['in_progress', 'disconnected'].includes(attempt.status)
          && now < attempt.endsAt!
        if (showQuestions && exam.type === 'on_site') {
          locationRecheckedAt = await this.locationGate.latestRecheckAt(tx, exam.id, attemptId)
        }
        const assigned = await this.assignedState(tx, attemptId, exam.id, showQuestions)
        questions = assigned.questions
        const saved = await tx.answer.findMany({
          where: { attemptId, questionId: { in: assigned.questionIds } },
          select: { questionId: true, selectedOptionIds: true, text: true, version: true, savedAt: true },
        })
        const byQuestionId = new Map(saved.map((answer) => [answer.questionId, answer]))
        answers = assigned.questionIds.flatMap((questionId) => {
          const answer = byQuestionId.get(questionId)
          return answer ? [{ questionId, selectedOptionIds: answer.selectedOptionIds,
            text: answer.text, version: answer.version, savedAt: answer.savedAt.toISOString() }] : []
        })
      }
      return {
        attemptId, examId: exam.id, status: attempt.status, serverTime: now.toISOString(),
        startedAt: attempt.startedAt?.toISOString() ?? null,
        endsAt: attempt.endsAt?.toISOString() ?? null,
        submittedAt: attempt.submittedAt?.toISOString() ?? null,
        submitReason: attempt.submitReason, lockReason: attempt.lockReason,
        contentAccess: proof ? 'protected' : 'metadata', questions, answers,
        ...(proof ? { examType: exam.type } : {}),
        ...(locationRecheckedAt ? { locationRecheckedAt: locationRecheckedAt.toISOString() } : {}),
        ...(attempt.admittedAt ? { admittedAt: attempt.admittedAt.toISOString() } : {}),
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted })
  }

  /** Save one personally assigned answer. The parent locks serialize this with lifecycle writers. */
  async saveAnswer(
    attemptId: string, questionId: string, studentId: string, input: SaveAttemptAnswerDto, proof?: ExamConnectionProof,
  ): Promise<SaveAttemptAnswerResponse> {
    const locator = await this.prisma.attempt.findFirst({
      where: { id: attemptId, studentId }, select: { examId: true },
    })
    if (!locator) throw attemptNotFound()
    return this.prisma.$transaction(async (tx) => {
      const exam = await this.exams.lockForSession(tx, locator.examId)
      if (!exam || exam.archivedAt !== null) throw attemptNotFound()
      await this.organizations.assertActiveForAttempt(tx, exam.organizationId)
      await this.invitations.assertEligibleAndLock(tx, exam.id, studentId)
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM attempts WHERE id = ${attemptId}::uuid AND student_id = ${studentId}::uuid FOR UPDATE
      `
      if (!locked) throw attemptNotFound()
      const attempt = await tx.attempt.findFirst({
        where: { id: attemptId, examId: exam.id, studentId },
        select: { status: true, startedAt: true, endsAt: true, submittedAt: true },
      })
      if (!attempt) throw attemptNotFound()
      // Admission is linearized here under the canonical database locks. A
      // later transport retirement does not revoke an already admitted request.
      this.connections.assertOwnership(attemptId, studentId, proof)
      const selection = await this.exams.frozenSelection(tx, exam.id)
      const snapshot = selection.find((row) => row.questionId === questionId)
      if (!snapshot || snapshot.frozenAt === null) throw attemptQuestionNotFound()
      const assignment = await tx.attemptQuestion.findFirst({
        where: { attemptId, examQuestionId: snapshot.id }, select: { optionOrder: true },
      })
      if (!assignment) throw attemptQuestionNotFound()
      const answer = normalizeAnswer(input, snapshot.frozen, assignment.optionOrder)
      const previous = await tx.answer.findUnique({
        where: { attemptId_questionId: { attemptId, questionId } },
        select: { id: true, selectedOptionIds: true, text: true, version: true, savedAt: true },
      })
      if (previous?.version === input.version) {
        if (sameAnswer(previous, answer)) {
          return { questionId, version: previous.version, savedAt: previous.savedAt.toISOString() }
        }
        throw stateConflict('This answer version contains different content.')
      }
      if (exam.status !== 'open' || attempt.status !== 'in_progress'
        || attempt.startedAt === null || attempt.endsAt === null || attempt.submittedAt !== null) {
        throw stateConflict('Attempt is not accepting answers.')
      }
      if (input.version !== (previous?.version ?? 0) + 1) {
        throw stateConflict('Answer version is stale. Reload the Attempt before saving again.')
      }
      // Sample the database wall clock after all validation reads, immediately before the write.
      const now = await databaseNow(tx)
      if (now >= attempt.endsAt) throw stateConflict('Attempt is not accepting answers.')
      if (previous) {
        const { count } = await tx.answer.updateMany({
          where: { id: previous.id, version: previous.version },
          data: { ...answer, version: input.version, savedAt: now },
        })
        if (count !== 1) throw stateConflict('Answer version changed. Reload the Attempt before saving again.')
      } else {
        await tx.answer.create({
          data: { attemptId, questionId, ...answer, version: input.version, savedAt: now },
          select: { id: true },
        })
      }
      return { questionId, version: input.version, savedAt: now.toISOString() }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted })
  }

  private async gates(
    tx: Prisma.TransactionClient, exam: SessionExamInfo, attemptId: string,
    admittedAt: Date | null, rulesAcceptedAt: Date | null,
  ): Promise<AttemptGateState> {
    const systemPassed = await this.systemGate.hasPassed(tx, attemptId)
    const locationPassed = exam.type === 'remote' || admittedAt !== null
      || await this.locationGate.hasPassed(tx, exam.id, attemptId)
    const rulesAccepted = rulesAcceptedAt !== null
    return { systemPassed, locationPassed, rulesAccepted,
      ready: systemPassed && locationPassed && rulesAccepted }
  }

  private async promoteReady(
    tx: Prisma.TransactionClient, exam: SessionExamInfo, attemptId: string,
    status: AttemptStatus, gates: AttemptGateState, studentId: string,
  ): Promise<AttemptStatus> {
    if (status !== 'invited' || !gates.ready) return status
    const { count } = await tx.attempt.updateMany({
      where: { id: attemptId, status: 'invited', startedAt: null }, data: { status: 'ready' },
    })
    if (count !== 1) throw stateConflict('Attempt state changed. Reload and try again.')
    await this.audit.record(tx, {
      actorId: studentId, action: 'attempt.ready', targetType: 'attempt', targetId: attemptId,
      organizationId: exam.organizationId,
    })
    return 'ready'
  }

  private async assignedState(
    tx: Prisma.TransactionClient, attemptId: string, examId: string, showQuestions: boolean,
  ): Promise<{ questions: AssignedQuestionResponse[]; questionIds: string[] }> {
    const rows = await tx.attemptQuestion.findMany({
      where: { attemptId }, orderBy: [{ position: 'asc' }, { id: 'asc' }],
      select: { examQuestionId: true, position: true, optionOrder: true },
    })
    const frozen = await this.exams.frozenSelection(tx, examId)
    const byId = new Map(frozen.map((row) => [row.id, row]))
    if (rows.length === 0 || new Set(rows.map((row) => row.examQuestionId)).size !== rows.length) {
      throw stateConflict('Published Exam content is incomplete.')
    }
    const selected = rows.map((assignment) => {
      const snapshot = byId.get(assignment.examQuestionId)
      if (!snapshot) throw stateConflict('Published Exam content is incomplete.')
      return { assignment, snapshot }
    })
    return {
      questionIds: selected.map(({ snapshot }) => snapshot.questionId),
      questions: showQuestions
        ? selected.map(({ assignment, snapshot }) => toStudentQuestion(
          assignment, snapshot, (fileId) => this.files.getDownloadUrl(fileId),
        )) : [],
    }
  }

  /** Minimal owner and state projection for access-control, Integrity and Location callers. */
  getAttemptAccess(attemptId: string, studentId: string): Promise<{ id: string; examId: string; studentId: string; status: AttemptStatus } | null> {
    return this.prisma.attempt.findUnique({
      where: { id: attemptId, studentId }, select: { id: true, examId: true, studentId: true, status: true },
    })
  }

  readIntegrityAttempt(tx: Prisma.TransactionClient, attemptId: string) {
    return tx.attempt.findUnique({
      where: { id: attemptId }, select: { id: true, examId: true, studentId: true, status: true, submittedAt: true },
    })
  }

  async lockAttemptForIntegrityDecision(tx: Prisma.TransactionClient, examId: string, attemptId: string) {
    const [attempt] = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM attempts WHERE id = ${attemptId}::uuid AND exam_id = ${examId}::uuid FOR UPDATE
    `
    return attempt ?? null
  }

  /** Locks the student's attempt row. The caller already holds the parent exam lock (lockForSession). */
  async lockStudentAttempt(tx: Prisma.TransactionClient, examId: string, attemptId: string, studentId: string) {
    const [attempt] = await tx.$queryRaw<{ status: AttemptStatus; endsAt: Date | null; submittedAt: Date | null }[]>`
      SELECT status, ends_at AS "endsAt", submitted_at AS "submittedAt"
      FROM attempts WHERE id = ${attemptId}::uuid AND student_id = ${studentId}::uuid AND exam_id = ${examId}::uuid
      FOR UPDATE
    `
    return attempt ?? null
  }

  readSubmittedAttemptScoreInputs(tx: Prisma.TransactionClient, examId: string, attemptId: string) {
    return tx.attempt.findFirst({
      where: { id: attemptId, examId, submittedAt: { not: null } },
      select: {
        studentId: true, attemptQuestions: { select: { examQuestionId: true } },
        answers: { select: { id: true, questionId: true } },
      },
    })
  }

  listIntegrityAttempts(tx: Prisma.TransactionClient, examId: string, attemptIds: string[]) {
    return tx.attempt.findMany({
      where: { examId, id: { in: attemptIds } },
      select: { id: true, studentId: true, status: true },
    })
  }

  /** Same counting semantics as the existing admin dashboard, from Attempt-owned rows. */
  async adminAttemptStats(startOfToday: Date): Promise<{
    totalAttempts: number; attemptsToday: number; liveAttempts: number; submittedAttempts: number
  }> {
    const [groups, attemptsToday] = await Promise.all([
      this.prisma.attempt.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.attempt.count({ where: { createdAt: { gte: startOfToday } } }),
    ])
    const counts = new Map(groups.map((row) => [row.status, row._count._all]))
    return {
      totalAttempts: groups.reduce((sum, row) => sum + row._count._all, 0),
      attemptsToday,
      liveAttempts: counts.get('in_progress') ?? 0,
      submittedAttempts: counts.get('submitted') ?? 0,
    }
  }

  /** One grouped query supplies the admin live totals and the per-Exam organization lookup keys. */
  async adminLiveAttemptStats(): Promise<{
    liveAttempts: number; disconnected: number; locked: number; byExam: Map<string, number>
  }> {
    const groups = await this.prisma.attempt.groupBy({
      by: ['examId', 'status'],
      where: { status: { in: ['in_progress', 'disconnected', 'locked'] } },
      _count: { id: true },
    })
    const byExam = new Map<string, number>()
    let liveAttempts = 0
    let disconnected = 0
    let locked = 0
    for (const row of groups) {
      const count = row._count.id
      liveAttempts += count
      if (row.status === 'disconnected') disconnected += count
      if (row.status === 'locked') locked += count
      byExam.set(row.examId, (byExam.get(row.examId) ?? 0) + count)
    }
    return { liveAttempts, disconnected, locked, byExam }
  }

  /** Existing admin "students" column counts every Attempt, regardless of status. */
  async adminAttemptCounts(examIds: readonly string[]): Promise<Map<string, number>> {
    if (examIds.length === 0) return new Map()
    const rows = await this.prisma.attempt.groupBy({
      by: ['examId'], where: { examId: { in: [...examIds] } }, _count: { _all: true },
    })
    return new Map(rows.map((row) => [row.examId, row._count._all]))
  }

  /** Submitted attempts per exam (a graded attempt keeps its submit time); an exam without any is missing */
  async countSubmitted(examIds: readonly string[], tx?: Prisma.TransactionClient): Promise<Map<string, number>> {
    if (examIds.length === 0) return new Map()

    const rows = await (tx ?? this.prisma).attempt.groupBy({
      by: ['examId'],
      where: { examId: { in: [...examIds] }, submittedAt: { not: null } },
      _count: { _all: true },
    })
    return new Map(rows.map((row) => [row.examId, row._count._all]))
  }

  /** Grading: the answers of submitted attempts to these questions of the exam. */
  async listAnswers(
    examId: string,
    questionIds: readonly string[],
    tx?: Prisma.TransactionClient,
  ): Promise<SubmittedAnswer[]> {
    if (questionIds.length === 0) return []
    return (tx ?? this.prisma).answer.findMany({
      where: { questionId: { in: [...questionIds] }, attempt: { examId, submittedAt: { not: null } } },
      select: { id: true, attemptId: true, questionId: true, selectedOptionIds: true, text: true },
    })
  }

  /** Grading: one answer of a submitted attempt, with its exam and student; null otherwise. */
  async getSubmittedAnswer(answerId: string, tx?: Prisma.TransactionClient): Promise<SubmittedAnswerDetail | null> {
    const answer = await (tx ?? this.prisma).answer.findUnique({
      where: { id: answerId },
      select: {
        id: true, attemptId: true, questionId: true, selectedOptionIds: true, text: true,
        attempt: { select: { examId: true, studentId: true, submittedAt: true } },
      },
    })
    if (!answer || answer.attempt.submittedAt === null) return null
    const { attempt, ...rest } = answer
    return { ...rest, examId: attempt.examId, studentId: attempt.studentId }
  }

  /** Grading: attempt id → student id. */
  async getStudentIds(attemptIds: readonly string[]): Promise<Map<string, string>> {
    if (attemptIds.length === 0) return new Map()
    const attempts = await this.prisma.attempt.findMany({
      where: { id: { in: [...new Set(attemptIds)] } },
      select: { id: true, studentId: true },
    })
    return new Map(attempts.map((attempt) => [attempt.id, attempt.studentId]))
  }

  /** Grading (US-36): attempt id → student id and submit time. */
  async getSubmittedAttempts(attemptIds: readonly string[]): Promise<Map<string, AttemptSubmission>> {
    if (attemptIds.length === 0) return new Map()
    const attempts = await this.prisma.attempt.findMany({
      where: { id: { in: [...new Set(attemptIds)] } },
      select: { id: true, studentId: true, submittedAt: true },
    })
    return new Map(attempts.map((attempt) => [attempt.id, { studentId: attempt.studentId, submittedAt: attempt.submittedAt }]))
  }

  /** Grading (US-36, integrity report): the ids of one attempt's answers. */
  async listAnswerIds(attemptId: string): Promise<string[]> {
    const answers = await this.prisma.answer.findMany({ where: { attemptId }, select: { id: true } })
    return answers.map((answer) => answer.id)
  }

  /** Grading: per question, how many submitted attempts received it (with drawCount, not every student does). */
  async countReceivedQuestions(examId: string, questionIds: readonly string[]): Promise<Map<string, number>> {
    if (questionIds.length === 0) return new Map()
    const rows = await this.prisma.attemptQuestion.findMany({
      where: { attempt: { examId, submittedAt: { not: null } }, examQuestion: { questionId: { in: [...questionIds] } } },
      select: { examQuestion: { select: { questionId: true } } },
    })
    const counts = new Map<string, number>()
    for (const { examQuestion } of rows) counts.set(examQuestion.questionId, (counts.get(examQuestion.questionId) ?? 0) + 1)
    return counts
  }

  /** Grading and Analytics: the submitted attempts of these exams with the questions each one received. */
  async listSubmittedAttempts(examIds: readonly string[], tx?: Prisma.TransactionClient): Promise<SubmittedAttemptRow[]> {
    if (examIds.length === 0) return []
    const rows = await (tx ?? this.prisma).attempt.findMany({
      where: { examId: { in: [...new Set(examIds)] }, submittedAt: { not: null } },
      orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        examId: true,
        studentId: true,
        status: true,
        startedAt: true,
        submittedAt: true,
        attemptQuestions: { orderBy: [{ position: 'asc' }, { id: 'asc' }], select: { examQuestion: { select: { questionId: true } } } },
      },
    })
    return rows.map(({ attemptQuestions, ...attempt }) => ({
      ...attempt,
      submittedAt: attempt.submittedAt!,
      questionIds: attemptQuestions.map((row) => row.examQuestion.questionId),
    }))
  }

  /** Student results: this student's submitted attempts, newest first. */
  async listStudentSubmissions(studentId: string): Promise<StudentSubmission[]> {
    const rows = await this.prisma.attempt.findMany({
      where: { studentId, submittedAt: { not: null } },
      orderBy: [{ submittedAt: 'desc' }, { id: 'asc' }],
      select: { id: true, examId: true, submittedAt: true },
    })
    return rows.map((row) => ({ ...row, submittedAt: row.submittedAt! }))
  }

  /** Student results: the student's attempt of this exam, only once submitted. */
  async getStudentSubmission(examId: string, studentId: string): Promise<StudentSubmission | null> {
    const row = await this.prisma.attempt.findUnique({
      where: { examId_studentId: { examId, studentId } },
      select: { id: true, examId: true, submittedAt: true },
    })
    if (!row || row.submittedAt === null) return null
    return { ...row, submittedAt: row.submittedAt }
  }

  /** Student results: the questions one attempt received, in the order the student saw them. */
  async listReceivedQuestions(attemptId: string): Promise<{ questionId: string; optionOrder: string[] }[]> {
    const rows = await this.prisma.attemptQuestion.findMany({
      where: { attemptId },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      select: { optionOrder: true, examQuestion: { select: { questionId: true } } },
    })
    return rows.map((row) => ({ questionId: row.examQuestion.questionId, optionOrder: row.optionOrder }))
  }

  /** Platform statistics: start and submit times of the attempts started in the range. */
  async listAttemptTimes(range: { from: Date; until: Date }): Promise<{ startedAt: Date; submittedAt: Date | null }[]> {
    const rows = await this.prisma.attempt.findMany({
      where: { startedAt: { gte: range.from, lt: range.until } },
      select: { startedAt: true, submittedAt: true },
    })
    return rows.flatMap((row) => (row.startedAt ? [{ startedAt: row.startedAt, submittedAt: row.submittedAt }] : []))
  }
}

export interface SubmittedAttemptRow {
  id: string
  examId: string
  studentId: string
  status: AttemptStatus
  startedAt: Date | null
  submittedAt: Date
  /** Empty when the exam gave every question (no question pool). */
  questionIds: string[]
}

export interface StudentSubmission {
  id: string
  examId: string
  submittedAt: Date
}

export interface SubmittedAnswer {
  id: string
  attemptId: string
  questionId: string
  selectedOptionIds: string[]
  text: string | null
}

export interface SubmittedAnswerDetail extends SubmittedAnswer {
  examId: string
  studentId: string
}

export interface AttemptSubmission {
  studentId: string
  submittedAt: Date | null
}

async function databaseNow(tx: Prisma.TransactionClient): Promise<Date> {
  const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
  return now
}

function assertLobbyOpen(exam: SessionExamInfo, now: Date): void {
  const availability = examEntryAvailability(exam, now)
  if (availability !== 'lobby' && availability !== 'start') {
    throw stateConflict('The Exam lobby is not open.')
  }
}

function assertStartWindow(exam: SessionExamInfo, now: Date): void {
  if (examEntryAvailability(exam, now) !== 'start') {
    throw stateConflict('The Exam start window is closed.')
  }
}

function chooseQuestions<T extends { id: string; frozen: Prisma.JsonValue | null; frozenAt: Date | null }>(
  selection: T[], exam: SessionExamInfo,
): T[] {
  if (selection.some((row) => row.frozen === null || row.frozenAt === null)
    || (exam.drawCount !== null && (!Number.isInteger(exam.drawCount) || exam.drawCount < 1 || exam.drawCount > selection.length))) {
    throw stateConflict('Published Exam content is incomplete.')
  }
  const pool = [...selection]
  if (exam.drawCount !== null || exam.shuffleQuestions) shuffle(pool)
  const chosen = pool.slice(0, exam.drawCount ?? pool.length)
  if (!exam.shuffleQuestions) {
    const original = new Map(selection.map((row, index) => [row.id, index]))
    chosen.sort((a, b) => original.get(a.id)! - original.get(b.id)!)
  }
  return chosen
}

function optionIds(frozen: Prisma.JsonValue | null, shuffleOptions: boolean): string[] {
  if (!frozen || typeof frozen !== 'object' || Array.isArray(frozen)
    || !('options' in frozen) || !Array.isArray(frozen.options)) {
    throw stateConflict('Published Question content is incomplete.')
  }
  const ids = frozen.options.map((option) => {
    if (!option || typeof option !== 'object' || Array.isArray(option)
      || typeof option.id !== 'string') throw stateConflict('Published Question options are incomplete.')
    return option.id
  })
  if (new Set(ids).size !== ids.length) throw stateConflict('Published Question options are inconsistent.')
  if (shuffleOptions) shuffle(ids)
  return ids
}

function shuffle<T>(values: T[]): void {
  for (let index = values.length - 1; index > 0; index--) {
    const other = randomInt(index + 1)
    ;[values[index], values[other]] = [values[other], values[index]]
  }
}

function examNotFound(): AppError { return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.') }
function attemptNotFound(): AppError { return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.') }
function stateConflict(message: string): AppError { return new AppError(HttpStatus.CONFLICT, 'CONFLICT', message) }
function attemptQuestionNotFound(): AppError { return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Question not found in this Attempt.') }

function normalizeAnswer(
  input: SaveAttemptAnswerDto, frozen: Prisma.JsonValue | null, optionOrder: string[],
): { selectedOptionIds: string[]; text: string | null } {
  if (!frozen || typeof frozen !== 'object' || Array.isArray(frozen)) {
    throw stateConflict('Published Question content is incomplete.')
  }
  if (frozen.type === 'short') {
    if (input.selectedOptionIds !== undefined) throw invalidAnswer({
      selectedOptionIds: ['A Short Answer requires text instead of selected options.'],
    })
    if (!isValidShortAnswerText(input.text)) throw invalidAnswer({ text: [SHORT_ANSWER_TEXT_ERROR] })
    return { selectedOptionIds: [], text: input.text }
  }
  if (frozen.type !== 'qcm_single' && frozen.type !== 'qcm_multiple') {
    throw stateConflict('Published Question content is incomplete.')
  }
  if (!Array.isArray(frozen.options) || frozen.options.length !== optionOrder.length
    || new Set(optionOrder).size !== optionOrder.length
    || frozen.options.some((option) => !option || typeof option !== 'object' || Array.isArray(option)
      || typeof option.id !== 'string' || !optionOrder.includes(option.id))) {
    throw stateConflict('Published Question options are inconsistent.')
  }
  if (!Array.isArray(input.selectedOptionIds) || input.text !== undefined
    || (frozen.type === 'qcm_single' && input.selectedOptionIds.length > 1)
    || new Set(input.selectedOptionIds).size !== input.selectedOptionIds.length
    || input.selectedOptionIds.some((id) => !optionOrder.includes(id))) throw invalidAnswer({
    selectedOptionIds: ['Supply valid selected options for the assigned Question.'],
  })
  return { selectedOptionIds: optionOrder.filter((id) => input.selectedOptionIds!.includes(id)), text: null }
}

function sameAnswer(
  saved: { selectedOptionIds: string[]; text: string | null },
  requested: { selectedOptionIds: string[]; text: string | null },
): boolean {
  return saved.text === requested.text && saved.selectedOptionIds.length === requested.selectedOptionIds.length
    && saved.selectedOptionIds.every((id, index) => id === requested.selectedOptionIds[index])
}

function invalidAnswer(fieldErrors: Record<string, string[]>): AppError {
  return new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED',
    'Answer does not match the assigned Question.', { fieldErrors })
}

function startedResponse(
  attemptId: string, examId: string, status: AttemptStatus, startedAt: Date, endsAt: Date, now: Date,
): StartAttemptResponse {
  return {
    attemptId, examId, status, startedAt: startedAt.toISOString(),
    endsAt: endsAt.toISOString(), serverTime: now.toISOString(),
  }
}
