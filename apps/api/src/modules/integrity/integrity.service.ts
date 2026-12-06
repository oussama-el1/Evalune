import { isDeepStrictEqual } from 'node:util'
import { examEntryAvailability, lobbyOpensAt } from '../../common/exam-entry-window'
import { ModuleRef } from '@nestjs/core'
import { EXAM_CONNECTION_HEADER } from '@evalune/contracts'
import { EXAM_CONNECTION_OWNERSHIP, type ExamConnectionOwnership } from '../exam-sessions/attempt-connection-proof'
import { InvitationsService } from '../invitations/invitations.service'
import { HttpStatus, Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { AttemptStatus, ExamStatus, IntegrityEvent, IntegrityEventType, Prisma, SecurityLevel } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AppError } from "../../common/errors/app-error";
import { INTEGRITY_ALERT, type IntegrityAlert } from "../../common/events";
import { AuthContext } from "../access-control/auth-context";
import { UpdateIntegrityPolicyRequestDto } from "./dto/update-integrity-policy.dto";
import { AuditService } from "../access-control/audit.service";
import { ExamAccessInfo, ExamsService } from "../exams/exams.service";
import { AttemptTransitionsService } from "../exam-sessions/attempt-transitions.service";
import type { GetIntegrityPolicyResponse, IntegrityPolicyResponse, IntegrityEventInput, SystemCheckItem, SystemCheckLobbyResponse, SystemCheckResponse, SystemCheckType } from "@evalune/contracts";
import { Request } from "express";
import { SubmitSystemCheckDto } from "./dto/submit-system-check.dto";
import { isDesktopChrome } from "./utils/desktop-chrome.util";
import { OrganizationsService } from "../organizations/organizations.service";
import { SubmitIntegrityEventsDto } from './dto/submit-integrity-events.dto'
import type { IntegrityEventResponse } from '@evalune/contracts'
import { CLIENT_EVENT_TYPES, countsAsViolation, EVENT_SEVERITY, MAX_COUNTED_EVENTS_PER_ATTEMPT, MAX_LOGGED_EVENTS_PER_ATTEMPT, SessionIntegrityEventType, TEACHER_NOTIFICATION_MESSAGES, validateEvents, WARNING_MESSAGES } from "./utils/integrity-event-rules";
import { NotificationsService } from '../notifications/notifications.service'

const MAX_SYSTEM_CHECKS_PER_ATTEMPT = 50

const examPath = (examId: string) => `/teacher/exams/${examId}`



@Injectable()
export class IntegrityService
{
	constructor (	private readonly prisma : PrismaService ,
					private readonly examsService : ExamsService ,
					private readonly auditService : AuditService ,
					private readonly organizations : OrganizationsService ,
					private readonly notifications: NotificationsService,
					private readonly events: EventEmitter2,
					private readonly attemptTransitions: AttemptTransitionsService,
                    private readonly invitations: InvitationsService,
                    private readonly moduleRef: ModuleRef ) {}
	
		/** The caller holds the parent Exam lock; no row is the valid S1 default. */
	async assertReadyForPublication(tx: Prisma.TransactionClient, examId: string): Promise<void> {
		const policy = await tx.integrityPolicy.findUnique({
			where: { examId },
			select: { securityLevel: true, violationRule: true, violationThreshold: true },
		})
		if (!policy) return
		const thresholdValid = policy.violationRule === 'warn_only'
			? policy.violationThreshold === null
			: policy.violationThreshold !== null && Number.isInteger(policy.violationThreshold)
				&& policy.violationThreshold > 0
		if (!thresholdValid) {
			throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
				fieldErrors: { integrityPolicy: ['The persisted violation rule and threshold are inconsistent.'] },
			})
		}
	}
	
	private async getPolicyExam(examId: string, auth: AuthContext)
	{
		   const exam  =  await this.examsService.findExamforPolicy(examId, auth)

			if (!exam)
				throw new AppError(HttpStatus.NOT_FOUND , "NOT_FOUND"  , 'Ressources not found' );

			if (auth.role === 'teacher' && exam.ownerId !== auth.userId)
    			throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.');
			const notStudent = exam.attempts.length === 0 && exam.invitations.length === 0
			if (auth.role === 'student' && notStudent )
				throw new AppError(HttpStatus.FORBIDDEN , 'FORBIDDEN'  , 'Unauthorized Action');

			return exam
	}

	async getPolicy(examId: string, auth: AuthContext): Promise<GetIntegrityPolicyResponse>
	{
			const exam = await this.getPolicyExam(examId, auth)
			if (!exam.integrityPolicy)
				return {
						examId : examId ,
						securityLevel : 'standard',
						violationRule : 'warn_only',
						violationThreshold : null
					}
			return {
				id: exam.integrityPolicy.id,
				examId: exam.id,
				securityLevel: exam.integrityPolicy.securityLevel,
				violationRule: exam.integrityPolicy.violationRule,
				violationThreshold: exam.integrityPolicy.violationThreshold,
				createdAt: exam.integrityPolicy.createdAt.toISOString(),
				updatedAt: exam.integrityPolicy.updatedAt.toISOString()

			}
		}

		async updatePolicy(examId : string , dto : UpdateIntegrityPolicyRequestDto , auth : AuthContext , exam : ExamAccessInfo) : Promise<IntegrityPolicyResponse>
		{
			if (auth.role !== 'teacher')
				throw new AppError(HttpStatus.FORBIDDEN , 'FORBIDDEN'  , 'Unauthorized Action');

			if (!exam) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found');

			if (auth.role === 'teacher' && exam?.ownerId !== auth.userId)
				throw new AppError(HttpStatus.FORBIDDEN , 'FORBIDDEN'  , 'Unauthorized Action');
			if (exam?.status !== 'draft')
				throw new AppError(HttpStatus.CONFLICT , 'CONFLICT'  , 'Exam is already set');

			const threshold = (dto.violationRule === 'warn_only') ? null : (dto.violationThreshold ?? 3)
			
			const policy = await this.prisma.$transaction(async (tx) => {

				const [lockedExam] = await tx.$queryRaw<{ id: string; status: ExamStatus; archivedAt: Date | null }[]>`
					SELECT id, status, archived_at AS "archivedAt"
					FROM "exams" WHERE id = ${examId}::uuid FOR UPDATE
				`
				if (!lockedExam)
					throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found');
				if (lockedExam.status !== 'draft')
					throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Exam is already set');
				if (lockedExam.archivedAt !== null)
					throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Archived exams cannot be edited.');

				const policy = await tx.integrityPolicy.upsert({
				where: { examId },
				create: {
					examId,
					securityLevel: dto.securityLevel,
					violationRule: dto.violationRule,
					violationThreshold: threshold,
				},
				update: {                //  What to change if it IS already there
					securityLevel: dto.securityLevel,
					violationRule: dto.violationRule,
					violationThreshold: threshold,
				},
				})
	
				await this.auditService.record(tx, {
					actorId: auth.userId,
					action: 'exam.integrity_policy_updated',
					targetType: 'exam',
					targetId: examId,
					details: {
						securityLevel: policy.securityLevel,
						violationRule: policy.violationRule,
						violationThreshold: policy.violationThreshold,
				},
				});

				return policy
			}) 

			return {
				id: policy.id,
				examId,
				securityLevel: policy.securityLevel,
				violationRule: policy.violationRule,
				violationThreshold: policy.violationThreshold,
				createdAt: policy.createdAt.toISOString(),
				updatedAt: policy.updatedAt.toISOString()

			}
		}

		async getSystemCheckPolicy(examId: string, auth: AuthContext): Promise<SystemCheckLobbyResponse>
		{
			const exam = await this.getPolicyExam(examId, auth)
			const level = exam.integrityPolicy?.securityLevel
			const strict = level === 'strict' || level === 'maximum'

			return {
				examId: exam.id,
				examTitle: exam?.title,
				examType: exam?.type,
				attempt: exam?.attempts[0] ?? null,
				requireChrome: true,
				requireFullscreen: strict,
				requireSingleDisplay: strict,
			}
		}

		async submitSystemCheck(attemptId: string, dto: SubmitSystemCheckDto, auth: AuthContext, req: Request) : Promise<SystemCheckResponse>
		{
			const attempt = await this.prisma.attempt.findUnique({
				where: { id: attemptId, studentId: auth.userId },
				select: { examId: true, status: true , exam: { select: { status: true , windowStartsAt: true, windowEndsAt: true } } },})
			
			if (!attempt)
				throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.');

			if (attempt.status !== 'invited')
				throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Attempt is not in a valid state for system checks.');
			if (attempt.exam?.status && (attempt?.exam?.status !== 'open' && attempt?.exam?.status !== 'published'))
				throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'The exam lobby is closed. Contact your teacher if you expected to join.');
			if (!attempt.exam?.windowStartsAt || !attempt.exam?.windowEndsAt) throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'The exam lobby has no opening schedule yet. Ask your teacher when to join.');
			const policy = await this.getSystemCheckPolicy(attempt.examId, auth) // get system policy eg (requireFullscreen, requireSingleDisplay, requireChrome)

			const requirements: Record<SystemCheckType, boolean> =
			{
				browser: policy.requireChrome,
				fullscreen: policy.requireFullscreen,
				screens: policy.requireSingleDisplay
			}

			// Detect duplicate checks
			const seen = new Set<SystemCheckType>()

			for (const res of dto.results)
			{
				if (seen.has(res.check))
					throw new AppError( HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', `Duplicate check type: ${res.check}` )
				seen.add(res.check)
			}


		//  Detect missing mandatory checks
		for (const [check, required] of Object.entries(requirements))
			{
				if (required && !seen.has(check as SystemCheckType))
					throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', `Missing required check: ${check}`)
			}

		// The browser claim must match the request headers; the other checks only the browser can see.
		const observations = dto.results.map(res => ({
			check: res.check,
			passed: res.check === 'browser' ? res.passed && isDesktopChrome(req.headers) : res.passed,
		}))

		//  overall result
		const allPassed = observations.every(res => !requirements[res.check] || res.passed)

		const failedChecks: Record<SystemCheckType, string> =
		{
			browser: 'Please use Google Chrome.',
			fullscreen: 'Please enable fullscreen mode.',
			screens: 'Please ensure only one display is connected.'
		}

		const results: SystemCheckItem[] = observations.map(res => ({
			check: res.check,
			passed: res.passed,
			fix: res.passed ? null : failedChecks[res.check]
		}))

		const locking = await this.prisma.$transaction(async (tx) =>
		{
			const [exam] = await tx.$queryRaw<{ status: ExamStatus; organizationId: string; windowStartsAt: Date | null; windowEndsAt: Date | null }[]>`
				SELECT status, organization_id AS "organizationId", window_starts_at AS "windowStartsAt", window_ends_at AS "windowEndsAt"
				FROM "exams" WHERE id = ${attempt.examId}::uuid FOR UPDATE
			`
			if (!exam)
				throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
			
			if (exam.status !== 'open' && exam.status !== 'published')
				throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'The exam lobby is closed. Contact your teacher if you expected to join.')

			const organization = await this.organizations.requireExisting(exam.organizationId, tx)
			if (organization.status === 'suspended')
				throw new AppError(HttpStatus.CONFLICT, 'ORGANIZATION_SUSPENDED', 'This exam is closed because its organization is suspended.')
			
			const [attemptForUpdate] = await tx.$queryRaw<{ status: AttemptStatus }[]>`SELECT status FROM "attempts" WHERE id = ${attemptId}::uuid AND student_id = ${auth.userId}::uuid FOR UPDATE`
				if (!attemptForUpdate)
				throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
				
				if (attemptForUpdate.status !== 'invited')
				throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Attempt is not in a valid state for system checks.')
				
			if (!exam.windowStartsAt || !exam.windowEndsAt)
				throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'The exam lobby has no opening schedule yet. Ask your teacher when to join.')

			const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
			const entry = examEntryAvailability(exam, now)
			if (entry === 'before_lobby') {
				const openingTime = new Intl.DateTimeFormat('en-GB', {
					dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
				}).format(lobbyOpensAt(exam.windowStartsAt))
				throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', `The exam lobby opens on ${openingTime} UTC. Try again then.`)
			}
			if (entry !== 'lobby' && entry !== 'start')
				throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'The time to join this exam has passed. Contact your teacher if you need help.')

			const savedChecks = await tx.systemCheck.count({ where: { attemptId } })
			if (savedChecks >= MAX_SYSTEM_CHECKS_PER_ATTEMPT)
				throw new AppError(HttpStatus.TOO_MANY_REQUESTS, 'TOO_MANY_REQUESTS', 'Too many system checks for this attempt. Ask your teacher to admit you.')

			const created = await tx.systemCheck.create({
				data: {
				attemptId,
				passed: allPassed,
				results: results.map(res => ({
					check: res.check,
					passed: res.passed,
					fix: res.fix
				}))
				}
			})
			return created
		})
		//  Persist the system check

		// // Member 2 :  Notify ExamSessions
		// await this.examSessionsService.recordGateResult(
		// 	attemptId,
		// 	'system',
		// 	allPassed
		// )

		return {
			id: locking.id,
			attemptId: locking.attemptId,
			passed: locking.passed,
			results,
			createdAt: locking.createdAt.toISOString()
		}
	}

  async submitIntegrityEvents(
    attemptId: string, dto: SubmitIntegrityEventsDto, auth: AuthContext, req: Request,
  ): Promise<IntegrityEventResponse> {
    const locator = await this.prisma.attempt.findFirst({
      where: { id: attemptId, studentId: auth.userId }, select: { examId: true },
    })
    if (!locator) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
    const events = new Map<string, IntegrityEventInput>()
    for (const event of dto.events) {
      validateEvents(event)
      const id = event.clientEventId.toLowerCase()
      const previous = events.get(id)
      if (previous && !sameBrowserEvent(previous, event)) throw eventIdentityConflict()
      if (!previous) events.set(id, { ...event, clientEventId: id })
    }
    // ExamSessions uses Integrity to record server events. Resolve its existing
    // ownership verifier at request time without importing its module here.
    const ownership = this.moduleRef.get<ExamConnectionOwnership>(EXAM_CONNECTION_OWNERSHIP, { strict: false })
    const proof = { token: req.get(EXAM_CONNECTION_HEADER), sessionId: req.sessionID }

    const { result, alerts, send, afterSubmit } = await this.prisma.$transaction(async tx => {
      const exam = await this.examsService.lockForSession(tx, locator.examId)
      if (!exam || exam.archivedAt !== null) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
      if (exam.status !== 'open' || !exam.windowStartsAt || !exam.windowEndsAt) {
        throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'This exam is not open and scheduled.')
      }
      await this.organizations.assertActiveForAttempt(tx, exam.organizationId)
      await this.invitations.assertEligibleAndLock(tx, exam.id, auth.userId)
      const [attempt] = await tx.$queryRaw<{
        status: AttemptStatus; endsAt: Date | null; submittedAt: Date | null
      }[]>`
        SELECT status, ends_at AS "endsAt", submitted_at AS "submittedAt"
        FROM attempts WHERE id = ${attemptId}::uuid AND student_id = ${auth.userId}::uuid
          AND exam_id = ${exam.id}::uuid FOR UPDATE
      `
      if (!attempt) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
      ownership.assertOwnership(attemptId, auth.userId, proof)
      const policy = await tx.integrityPolicy.findUnique({ where: { examId: exam.id } })
        ?? { securityLevel: 'standard', violationRule: 'warn_only', violationThreshold: null } as const
      const threshold = policy.violationRule === 'warn_only' ? null : policy.violationThreshold
      const existing = await tx.integrityEvent.findMany({
        where: { attemptId, clientEventId: { in: [...events.keys()] } },
        select: { id: true, type: true, clientEventId: true, countsAsViolation: true,
          occurredAt: true, durationMs: true, details: true },
      })
      const unseen = new Map(events)
      for (const event of existing) {
        if (!event.clientEventId) continue
        const requested = unseen.get(event.clientEventId)
        if (!requested || !sameBrowserEvent(event, requested)) throw eventIdentityConflict()
        unseen.delete(event.clientEventId)
      }
      const counted = await this.countViolations(tx, attemptId)
      const logged = await tx.integrityEvent.count({
        where: { attemptId, countsAsViolation: false, type: { in: [...CLIENT_EVENT_TYPES] } },
      })
      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
      ownership.assertOwnership(attemptId, auth.userId, proof)
      const active = attempt.status === 'in_progress' && attempt.submittedAt === null
        && attempt.endsAt !== null && now < attempt.endsAt
      // An inactive Attempt can recover saved warnings with the same live
      // credential. Unseen IDs cannot write events or trigger a transition.
      if (!active && unseen.size !== 0) {
        throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Your exam is not currently active.')
      }
      const newCounted: IntegrityEventInput[] = []
      const newLogged: IntegrityEventInput[] = []
      for (const event of unseen.values()) {
        const target = countsAsViolation(event, policy.securityLevel) ? newCounted : newLogged
        target.push(event)
      }
      if (counted + newCounted.length > MAX_COUNTED_EVENTS_PER_ATTEMPT) {
        throw new AppError(HttpStatus.TOO_MANY_REQUESTS, 'TOO_MANY_REQUESTS', 'Too many integrity events for this attempt.')
      }
      const keptLogged = newLogged.slice(0, Math.max(0, MAX_LOGGED_EVENTS_PER_ATTEMPT - logged))
      const pending = [...newCounted, ...keptLogged]
      const inserted = pending.length ? await tx.integrityEvent.createManyAndReturn({
        data: pending.map(event => ({
          attemptId, examId: exam.id, clientEventId: event.clientEventId, type: event.type,
          severity: EVENT_SEVERITY[event.type], occurredAt: new Date(event.occurredAt),
          durationMs: event.durationMs ?? null, details: event.details as Prisma.InputJsonObject | undefined,
          countsAsViolation: countsAsViolation(event, policy.securityLevel),
        })),
        skipDuplicates: true,
      }) : []
      const newViolations = inserted.filter(event => event.countsAsViolation)
      const violationCount = counted + newViolations.length
      const consequence = newViolations.length > 0 && threshold !== null && violationCount >= threshold
      let status = attempt.status
      let afterSubmit: (() => void) | undefined
      if (consequence && policy.violationRule === 'lock_after') {
        status = await this.attemptTransitions.lock(tx, attemptId, 'violation_rule', null)
      } else if (consequence && policy.violationRule === 'auto_submit_after') {
        const submission = await this.attemptTransitions.submit(tx, attemptId, 'violation_rule', null, now)
        status = submission.status
        afterSubmit = () => submission.afterCommit((name, event) => this.events.emit(name, event))
      }

      const alerts: IntegrityAlert[] = newViolations.map(event => ({
        attemptId, examId: exam.id, type: event.type, severity: event.severity,
        occurredAt: event.occurredAt, violationCount,
      }))
      const send = consequence ? await this.notifications.notify(tx, {
        userIds: [exam.ownerId], category: 'alert', type: INTEGRITY_ALERT,
        title: policy.violationRule === 'lock_after' ? 'Exam session locked' : 'Exam automatically submitted',
        body: policy.violationRule === 'lock_after'
          ? `A student's exam was locked after reaching ${violationCount} rule violations.`
          : `A student's exam was automatically submitted after reaching ${violationCount} rule violations.`,
        payload: { attemptId, examId: exam.id, eventIds: newViolations.map(event => event.id), violationCount },
        targetUrl: examPath(exam.id),
      }) : null
      return {
        result: {
          attemptId, attemptStatus: status, violationCount,
          warningsRemaining: threshold === null ? null : Math.max(0, threshold - violationCount),
          warnings: [...existing, ...inserted].filter(event => event.countsAsViolation).map(event => ({
            eventId: event.id, type: event.type, message: WARNING_MESSAGES[event.type] ?? 'An exam rule was violated.',
          })),
        },
        alerts, send, afterSubmit,
      }
    })
    afterSubmit?.()
    send?.()
    for (const alert of alerts) this.events.emit(INTEGRITY_ALERT, alert)
    return result
  }

async countViolations(tx: Prisma.TransactionClient, attemptId: string): Promise<number>
{
	return tx.integrityEvent.count({ where: { attemptId, countsAsViolation: true } })
}

/** Grading overview: the exam's open cases, oldest first, with the attempt's latest counted violation. */
async listOpenCases(examId: string): Promise<OpenIntegrityCase[]>
{
	const cases = await this.prisma.integrityCase.findMany({
		where: { examId, status: 'open' },
		orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
		select: { id: true, attemptId: true, source: true },
	})
	if (cases.length === 0)
		return []
	const events = await this.prisma.integrityEvent.findMany({
		where: { attemptId: { in: [...new Set(cases.map((row) => row.attemptId))] }, countsAsViolation: true },
		orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
		select: { attemptId: true, type: true },
	})
	const latest = new Map<string, string>()
	for (const event of events)
		if (!latest.has(event.attemptId)) latest.set(event.attemptId, event.type)
	return cases.map((row) => ({ ...row, latestViolationType: latest.get(row.attemptId) ?? null }))
}

async recordServerEvent(tx: Prisma.TransactionClient, attemptId: string, type: SessionIntegrityEventType) 
{
	const attempt = await tx.attempt.findUnique({where: { id: attemptId }, select: { examId: true }})
	if (!attempt)
		throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')

	  const record = await tx.integrityEvent.create({
											data:
											{
												attemptId,
												examId: attempt.examId,
												type,
												severity: EVENT_SEVERITY[type],
												occurredAt: new Date(),
												countsAsViolation: false
											}})
		const send = await this.notifyIntegrityAlert(tx, record)
		return {record , send}									
}

async recordOutOfArea(tx: Prisma.TransactionClient, attemptId: string)
{
  const attempt = await tx.attempt.findUnique({
    where: { id: attemptId },
    select: { examId: true },
  })

  if (!attempt) 
    throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam session not found.')

  const record = await tx.integrityEvent.create({
    data: {
      attemptId,
      examId: attempt.examId,
      type: 'OUT_OF_AREA',
      severity: EVENT_SEVERITY.OUT_OF_AREA,
      occurredAt: new Date(),
      countsAsViolation: false,
    },
  })

  const violationCount = await tx.integrityEvent.count({
    where: { attemptId, countsAsViolation: true },
  })

  const alert: IntegrityAlert = {
    attemptId: record.attemptId,
    examId: record.examId,
    type: record.type,
    severity: record.severity,
    occurredAt: record.occurredAt,
    violationCount,
  }

  const send = await this.notifyIntegrityAlert(tx, record) // Notify the teacher of an integrity alert

  return { record, alert, send }
}






// Notify the teacher of an integrity alert
async notifyIntegrityAlert(tx: Prisma.TransactionClient, event: IntegrityEvent)
{
  const exam = await tx.exam.findUnique({
    where: { id: event.examId },
    select: { ownerId: true }
  })

  if (!exam) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
  if (!exam.ownerId) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam owner not found.')

  const message = TEACHER_NOTIFICATION_MESSAGES[event.type]
  if (!message) return null

  return this.notifications.notify(tx, { 
    userIds: [exam.ownerId],
    category: 'alert',
    type: 'integrity.alert',
    title: 'Exam integrity alert',
    body: TEACHER_NOTIFICATION_MESSAGES[event.type] ?? 'An integrity event has occurred during the exam.',
    payload: {
      eventId: event.id,
      attemptId: event.attemptId,
      examId: event.examId,
      type: event.type,
      severity: event.severity
    },
    targetUrl: examPath(event.examId),
  })
}




}

export interface OpenIntegrityCase {
	id: string
	attemptId: string
	source: string
	latestViolationType: string | null
}


type ComparableBrowserEvent = {
  type: IntegrityEventType
  occurredAt: string | Date
  durationMs?: number | null
  details?: unknown
}

function sameBrowserEvent(previous: ComparableBrowserEvent, next: IntegrityEventInput) {
  return previous.type === next.type
    && new Date(previous.occurredAt).getTime() === new Date(next.occurredAt).getTime()
    && (previous.durationMs ?? null) === (next.durationMs ?? null)
    && isDeepStrictEqual(previous.details ?? null, next.details ?? null)
}

function eventIdentityConflict() {
  return new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'An integrity event ID was reused with different content.')
}
