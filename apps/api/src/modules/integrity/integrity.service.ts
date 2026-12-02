import { HttpStatus, Injectable } from "@nestjs/common";
import { AttemptStatus, ExamStatus, IntegrityEventType, Prisma, SecurityLevel } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AppError } from "../../common/errors/app-error";
import { AuthContext } from "../access-control/auth-context";
import { UpdateIntegrityPolicyRequestDto } from "./dto/update-integrity-policy.dto";
import { AuditService } from "../access-control/audit.service";
import { ExamAccessInfo, ExamsService } from "../exams/exams.service";
import type { GetIntegrityPolicyResponse, IntegrityPolicyResponse, SystemCheckItem, SystemCheckLobbyResponse, SystemCheckResponse, SystemCheckType } from "@evalune/contracts";
import { Request } from "express";
import { SubmitSystemCheckDto } from "./dto/submit-system-check.dto";
import { isDesktopChrome } from "./utils/desktop-chrome.util";
import { OrganizationsService } from "../organizations/organizations.service";
import { SubmitIntegrityEventsDto } from './dto/submit-integrity-events.dto'
import type { IntegrityEventResponse } from '@evalune/contracts'
import { request } from "express";
import { CLIENT_EVENT_TYPES, getIntegrityAction } from "./utils/integrity-event-rules";

const LOBBY_LEAD_TIME_MS = 15 * 60 * 1000
const MAX_SYSTEM_CHECKS_PER_ATTEMPT = 50



@Injectable()
export class IntegrityService
{
	constructor (private readonly prisma : PrismaService , private readonly examsService : ExamsService , private readonly auditService : AuditService , private readonly organizations : OrganizationsService ) {}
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
			const attempt = req.attempt ?? await this.prisma.attempt.findUnique({
				where: { id: attemptId, studentId: auth.userId },
				select: { examId: true, status: true , exam: { select: { status: true } } },})
			
			if (!attempt)
				throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.');

			if (attempt.status !== 'invited')
				throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Attempt is not in a valid state for system checks.');
			if (attempt.exam?.status && (attempt?.exam?.status !== 'open' && attempt?.exam?.status !== 'published'))
				throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'The exam lobby is closed. Contact your teacher if you expected to join.');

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

			const now = Date.now()
			const lobbyOpensAt = exam.windowStartsAt.getTime() - LOBBY_LEAD_TIME_MS
			if (now < lobbyOpensAt) {
				const openingTime = new Intl.DateTimeFormat('en-GB', {
					dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
				}).format(lobbyOpensAt)
				throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', `The exam lobby opens on ${openingTime} UTC. Try again then.`)
			}
			if (now > exam.windowEndsAt.getTime())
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

async submitIntegrityEvents(attemptId: string, dto: SubmitIntegrityEventsDto, auth: AuthContext,  req : Request): Promise<IntegrityEventResponse>
{

  const attempt = await this.prisma.attempt.findUnique({
    where: {
      id: attemptId,
      studentId: auth.userId,
    },
    include: { exam: { select : { id: true, status: true, integrityPolicy: true,} ,}, }
  })

  if (!attempt)
    throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.',)
  if (attempt.status !==  'in_progress')
	throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Attempt is not in a valid state for integrity events.',)
  if (attempt.exam?.status !== 'open')
	throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Exam is not in a valid state for integrity events.',)

  const policy = attempt.exam.integrityPolicy ?? { securityLevel: 'standard', violationRule: 'warn_only', violationThreshold: null }
  const check = dto.events.find((ev) => {!CLIENT_EVENT_TYPES.has(ev.type)})
  if (check)
	throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', `Invalid event type: ${check.type}`)

   for (const event of dto.events)
   {
		const countAction = getIntegrityAction(event.type, policy.securityLevel) === 'count'
   }




  // Remaining logic
}


}



