import { examEntryAvailability, lobbyOpensAt } from '../../common/exam-entry-window'
import { HttpStatus, Injectable } from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { INTEGRITY_ALERT } from "../../common/events";
import { ExamAccessInfo, ExamsService } from "../exams/exams.service";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../access-control/audit.service";
import { AttemptStatus, ExamInvitationStatus, ExamStatus, GetLocationRuleResponse, LocationCheckResponse, LocationRuleResponse, LocationVerificationResult, RoomCodeResponse, StudentLocationRuleResponse, UpdateLocationRule,} from "@evalune/contracts";
import { AppError } from "../../common/errors/app-error";
import { AuthContext } from "../access-control/auth-context";
import { LocationCheck, LocationRule, Prisma } from "../../generated/prisma/client";
import { randomBytes } from "node:crypto";
import { UpdateLocationRuleRequestDto } from "./dto/update-location-rule.dto";
import { generateRoomCode, ROOM_CODE_PERIOD_SECONDS, verifyRoomCode } from "./utils/room-code.utils";
import { LocationCheckRequestDto, LocationRecheckRequestDto } from "./dto/location-check.dto";
import { buildLocationChecks } from "./utils/build-location-checks";
import { isValidCidr } from './utils/ip-match.util'
import { OrganizationsService } from "../organizations/organizations.service";
import { isConfirmedOutside } from "./utils/geo-distance.util";
import { IntegrityService } from "../integrity/integrity.service";
import { AttemptTransitionsService } from "../exam-sessions/attempt-transitions.service";
import { InvitationsService } from "../invitations/invitations.service";
import { EXAM_CONNECTION_OWNERSHIP, type ExamConnectionOwnership, type ExamConnectionProof } from '../exam-sessions/attempt-connection-proof';
import { ModuleRef } from '@nestjs/core'


// At two rows every five minutes, this covers 12 hours of scheduled rechecks.
const MAX_LOCATION_RECHECK_ROWS_PER_ATTEMPT = 200
const STILL_INVITED: ExamInvitationStatus[] = ['invited', 'opened', 'joined']
const MAX_LOCATION_INIT_CHECKS = 50

const responseSelect = {
  id: true,
  examId: true,
  mapEnabled: true,
  centerLat: true,
  centerLng: true,
  radiusM: true,
  networkEnabled: true,
  ipRanges: true,
  roomCodeEnabled: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.LocationRuleSelect

type LocationRuleRow = Prisma.LocationRuleGetPayload<{ select: typeof responseSelect }>

@Injectable()
export class LocationService {
  constructor(
    private readonly exams: ExamsService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly organizations: OrganizationsService,
    private readonly integrityService: IntegrityService,
    private readonly events: EventEmitter2,
    private readonly attemptTransitions: AttemptTransitionsService,
    private readonly invitations: InvitationsService,
    private readonly moduleRef: ModuleRef,
  ) {}

  /** All enabled methods must pass in the most recent initial check batch. */
  async hasPassedInitialGate(tx: Prisma.TransactionClient, examId: string, attemptId: string): Promise<boolean> {
    const rule = await tx.locationRule.findUnique({
      where: { examId },
      select: { mapEnabled: true, networkEnabled: true, roomCodeEnabled: true },
    })
    if (!rule) return false
    const required = [
      rule.mapEnabled ? 'map_area' : null,
      rule.networkEnabled ? 'school_network' : null,
      rule.roomCodeEnabled ? 'room_code' : null,
    ].filter((method): method is 'map_area' | 'school_network' | 'room_code' => method !== null)
    if (required.length === 0) return false
    const latest = await tx.locationCheck.findFirst({
      where: { attemptId, examId, kind: 'initial' }, orderBy: [{ checkedAt: 'desc' }, { id: 'desc' }],
      select: { checkedAt: true },
    })
    if (!latest) return false
    const batch = await tx.locationCheck.findMany({
      where: { attemptId, examId, kind: 'initial', checkedAt: latest.checkedAt },
      select: { method: true, passed: true },
    })
    // Timestamp collisions may reject a valid batch, but cannot turn a failed check into a pass.
    return batch.every((check) => check.passed) && required.every((method) => batch.some((check) => check.method === method))
  }

    async getRule(examId: string): Promise<GetLocationRuleResponse> {
    const rule = await this.prisma.locationRule.findUnique({ where: { examId }, select: responseSelect })
    return rule ? toResponse(rule) : null
  }

  /** The caller holds the parent Exam lock; inspect the persisted rule in that transaction. */
  async assertReadyForPublication(tx: Prisma.TransactionClient, examId: string): Promise<void> {
    const rule = await tx.locationRule.findUnique({
      where: { examId },
      select: {
        mapEnabled: true, centerLat: true, centerLng: true, radiusM: true,
        networkEnabled: true, ipRanges: true, roomCodeEnabled: true, roomCodeSecret: true,
      },
    })
    const fieldErrors: Record<string, string[]> = {}
    if (!rule || !(rule.mapEnabled || rule.networkEnabled || rule.roomCodeEnabled)) {
      fieldErrors.locationRule = ['Enable at least one location verification method.']
    } else {
      if (rule.mapEnabled && (rule.centerLat === null || rule.centerLng === null
        || rule.centerLat.toNumber() < -90 || rule.centerLat.toNumber() > 90
        || rule.centerLng.toNumber() < -180 || rule.centerLng.toNumber() > 180
        || rule.radiusM === null || rule.radiusM < 50 || rule.radiusM > 500)) {
        fieldErrors.locationRule = ['Map verification is incomplete.']
      }
      if (rule.networkEnabled && (rule.ipRanges.length === 0 || rule.ipRanges.some((range) => !isValidCidr(range)))) {
        fieldErrors.locationRule = ['Network verification needs at least one IP range.']
      }
      if (rule.roomCodeEnabled && !rule.roomCodeSecret) {
        fieldErrors.locationRule = ['Room-code verification is incomplete.']
      }
    }
    if (Object.keys(fieldErrors).length) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', { fieldErrors })
    }
  }

  async getStudentRule(examId: string): Promise<StudentLocationRuleResponse | null> {
    const rule = await this.getRule(examId)
    if (!rule) return null
    const exam = await this.exams.getSummary(examId)
    if (!exam) throw examNotFound()
    return {
      ...rule,
      centerLat: null,
      centerLng: null,
      ipRanges: [],
      examTitle: exam.title,
    }
  }
    async updateLocationRule(exam: ExamAccessInfo, input: UpdateLocationRule, auth: AuthContext,): Promise<LocationRuleResponse>
    {

    if (auth.role !== 'teacher')
      throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', "You don't have permission to access this resource.")
    if (exam.ownerId !== auth.userId) throw examNotFound()

    const examId = exam.id
    const organizationId = exam.organizationId

    return this.prisma.$transaction(async (tx) =>
    {
      if (!(await this.organizations.getMembership(organizationId, auth.userId, tx))) throw examNotFound()
      await this.organizations.requireWritable(organizationId, tx)
      await this.exams.claimOnSiteDraftLocationUpdate(tx, examId, auth.userId, organizationId)

      let roomCodeSecret: string | null = null
      if (input.roomCodeEnabled)
        {
            const existing = await tx.locationRule.findUnique({
            where: { examId },
            select: { roomCodeSecret: true },
            })
        roomCodeSecret = existing?.roomCodeSecret ?? randomBytes(32).toString('hex')
      }

      const data =
      {
        mapEnabled: input.mapEnabled,
        centerLat: input.mapEnabled ? coordinate(input.centerLat!) : null,
        centerLng: input.mapEnabled ? coordinate(input.centerLng!) : null,
        radiusM: input.mapEnabled ? input.radiusM! : null,
        networkEnabled: input.networkEnabled,
        ipRanges: input.networkEnabled ? input.ipRanges! : [],
        roomCodeEnabled: input.roomCodeEnabled,
        roomCodeSecret,
      }
      const rule = await tx.locationRule.upsert({
        where: { examId },
        create: { examId, ...data },
        update: data,
        select: responseSelect,
      })
      await this.audit.record(tx, {
        actorId: auth.userId,
        action: 'exam.location_rule_updated',
        targetType: 'exam',
        targetId: examId,
        organizationId,
        details: {
          mapEnabled: rule.mapEnabled,
          networkEnabled: rule.networkEnabled,
          roomCodeEnabled: rule.roomCodeEnabled,
        },
      })
      return toResponse(rule)
    })
  }

    async getRoomCode(examId: string): Promise<RoomCodeResponse> // for the live room code screen
    {
        const rule = await this.prisma.locationRule.findUnique({
            where: { examId },
            select: {
                id: true,
                roomCodeEnabled: true,
                roomCodeSecret: true,
               exam: {
                    select: {
                        title: true,
                        group: true,
                        type: true,
                        durationMinutes: true,
                        windowStartsAt: true,
                        windowEndsAt: true,
                        _count: { select: { invitations: { where: { status: { in: STILL_INVITED } } } } },
                        attempts: { select: { status: true } },
                    },
                }
            },
        })

        if (!rule)
            throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Location rule not found.',)
            
        if (!rule.roomCodeEnabled || !rule.roomCodeSecret)
            throw new AppError(HttpStatus.CONFLICT, 'CONFLICT','Room code verification is not enabled for this exam.',)

         const now = Date.now()

        let code = generateRoomCode(rule.roomCodeSecret , now)
        if (!code)
            throw new AppError(HttpStatus.INTERNAL_SERVER_ERROR, 'INTERNAL_ERROR','Failed to generate room code.',)

        const secondsPassed = Math.floor((now / 1000) % ROOM_CODE_PERIOD_SECONDS)
        const expiresInSeconds = ROOM_CODE_PERIOD_SECONDS - secondsPassed
        const validUntil = new Date(now + expiresInSeconds * 1000).toISOString()

        const attempts = rule.exam?.attempts ?? []

        const totalInvited = Math.max(
            rule.exam?._count?.invitations ?? 0,
            attempts.length,
        )

        // Students who passed check-in (ready, active in progress, or submitted)
        const checkedIn = attempts.filter(
            (a) => a.status !== 'invited',
        ).length

        // Students invited but not yet checked in
        const waiting = Math.max(0, totalInvited - checkedIn)
        const exam = rule.exam

         return {
            code,
            expiresInSeconds,
            periodSeconds: ROOM_CODE_PERIOD_SECONDS,
            validUntil,
            examTitle : rule.exam.title,
            stats :
            {
                checkedIn,
                waiting,
                invited : totalInvited,
                group : exam.group ?? null,
                durationMinutes : rule.exam.durationMinutes,
                windowStartsAt : exam.windowStartsAt?.toISOString(),
                windowEndsAt : exam.windowEndsAt?.toISOString(),
            }
        }
    }



    // init check
    async verifyAttemptLocation(attemptId : string , dto : LocationCheckRequestDto , clientIp : string , auth : AuthContext)
    {
        const attempt = await this.prisma.attempt.findUnique(
            {
                where : {id : attemptId , studentId : auth.userId},
                include : {locationChecks : true , exam : {select : {id : true , locationRule : true , type : true , status : true, windowStartsAt: true , windowEndsAt: true , lateJoinMinutes: true} } } ,
            },)

        if (!attempt || attempt.studentId !== auth.userId) throw new AppError(HttpStatus.NOT_FOUND , 'NOT_FOUND' , "Attempt not found !")

        if (attempt.status !==  'invited') throw new AppError(HttpStatus.CONFLICT , 'CONFLICT' , 'The initial location check is only available while the attempt is in the lobby.')

        if (attempt.exam.status !== 'open' &&  attempt.exam.status !== 'published') throw new AppError(HttpStatus.CONFLICT , 'CONFLICT' , 'The initial location check is only available while the exam is open or published.')
      
        // Read the authoritative time before the non-writing Remote compatibility response.
        if (attempt.exam.type === 'remote') {
            const [{ now }] = await this.prisma.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
            assertInitialLocationWindow(attempt.exam, now)
            return { passed: true, checks: [] }
        }

        const rule = attempt.exam.locationRule
        if (!rule && attempt.exam.type === 'on_site') throw new AppError(HttpStatus.NOT_FOUND , 'NOT_FOUND' , 'The exam’s location verification is misconfigured.')

        if (rule && (!rule.mapEnabled && !rule.networkEnabled && !rule.roomCodeEnabled))
            throw new AppError(HttpStatus.NOT_FOUND , 'NOT_FOUND' , 'The exam’s location verification is misconfigured.')

        const howManyChecks = (rule?.mapEnabled ? 1 : 0) + (rule?.networkEnabled ? 1 : 0) + (rule?.roomCodeEnabled ? 1 : 0)
        const checks : Prisma.LocationCheckUncheckedCreateInput[] = buildLocationChecks(attempt , dto , clientIp, 'initial' )
         if (checks.length !== howManyChecks)
            throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'The exam’s map verification is misconfigured.',)

        const createdChecks = await this.prisma.$transaction(async (tx) =>
        {
            // Match ExamSessions' Exam -> Attempt lock order before the LocationCheck FK read.
            const exam_locked = await this.exams.lockForSession(tx, attempt.examId)
            if (!exam_locked || exam_locked.archivedAt !== null)
                throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
            const [attempt_locked] = await  tx.$queryRaw<{ id: string; status: AttemptStatus }[]>`SELECT id , status FROM "attempts" WHERE id = ${attemptId}::uuid FOR UPDATE`
            if (!attempt_locked)
                throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
            if (attempt_locked?.status !== 'invited')
                throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'The initial location check is only available while the attempt is in the lobby.')
            const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
            assertInitialLocationWindow(exam_locked, now)
             const savedChecks = await tx.locationCheck.count({ where: { attemptId, kind: 'initial', method: { not: 'manual' } } })
            if (savedChecks + checks.length > MAX_LOCATION_INIT_CHECKS)
                throw new AppError(HttpStatus.TOO_MANY_REQUESTS, 'TOO_MANY_REQUESTS', 'Too many initial location checks for this attempt.')
            return await Promise.all(checks.map((data) => tx.locationCheck.create({ data })))
        }
                            )

        const overallPassed = createdChecks.every((c) => c.passed)

        const failedReasons = createdChecks
            .filter((c) => !c.passed && c.failureReason)
            .map((c) => c.failureReason!)

         const errorMessage = overallPassed ? null : failedReasons.join('; ')

         const formattedChecks: LocationCheckResponse[] = this.CheckToResponse(createdChecks)

         // if (overallPassed) ExamSessionsService.recordGateResult(attemptId, 'location', passed)
        return {
                passed: overallPassed,
                checks: formattedChecks,
                errorMessage: overallPassed ? null : errorMessage,
                }
    }


async recheckAttemptLocation(attemptId: string, dto: LocationRecheckRequestDto, clientIp: string, auth: AuthContext, proof: ExamConnectionProof): Promise<LocationVerificationResult>
{
    const attempt = await this.prisma.attempt.findUnique(
            {
                where : {id : attemptId , studentId : auth.userId},
                select : {examId : true},
            },)

    if (!attempt) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found!')
    const ownership = this.moduleRef.get<ExamConnectionOwnership>(EXAM_CONNECTION_OWNERSHIP, { strict: false })
    const {createdChecks, outOfAreaResult} = await this.prisma.$transaction(async (tx) =>
        {
          // await this.attemptTransitions.lockParents(tx, attemptId)
            const exam = await this.exams.lockForSession(tx, attempt.examId)

            if (!exam || exam.archivedAt !== null)
                throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.',)

            if (exam.status !== 'open')
                throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.',)

            await this.organizations.assertActiveForAttempt(tx, exam.organizationId)

            await this.invitations.assertEligibleAndLock(tx, exam.id, auth.userId)

            const [attempt_locked] = await tx.$queryRaw<{ id: string; status: AttemptStatus, ends_at : Date | null }[]
                                        >`SELECT id , status , ends_at FROM "attempts" WHERE id = ${attemptId}::uuid AND student_id = ${auth.userId}::uuid AND exam_id = ${exam.id}::uuid FOR UPDATE`

            if (!attempt_locked)
                throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.',)

            if (attempt_locked.status !== 'in_progress')
                throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Location verification is unavailable because your exam is not currently active.',)

            const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
            if (!attempt_locked.ends_at || now >= attempt_locked.ends_at)
                throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Your exam time has ended.',)

            ownership.assertOwnership(attemptId, auth.userId, proof) 

            if (exam.type === 'remote')
                return {createdChecks : [] , outOfAreaResult : null}

            const rule = await tx.locationRule.findUnique(
                {
                    where : {examId : exam.id}
                })

            if (!rule || (!rule.mapEnabled && !rule.networkEnabled && !rule.roomCodeEnabled))
                throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'The exam’s location verification is misconfigured.',)

            // Room code is not checked on recheck
            const howManyChecks = (rule.mapEnabled ? 1 : 0) + (rule.networkEnabled ? 1 : 0)

            const checks = buildLocationChecks(
                {
                    id : attemptId,
                    examId : exam.id,
                    exam : {locationRule : rule}
                },
                dto , clientIp , 'recheck'
            )

            const mapCheck = checks.find((c) => c.method === 'map_area')

            const confirmedOutside = rule.mapEnabled === true && rule.radiusM != null && mapCheck !== undefined && !mapCheck.passed && isConfirmedOutside(mapCheck.distanceM ?? null, dto.accuracyM ?? null, rule.radiusM)

            if (checks.length !== howManyChecks)
                throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'The exam’s map verification is misconfigured.',)

            if (checks.length === 0)
                return {createdChecks : [] , outOfAreaResult : null}

            const savedChecks = await tx.locationCheck.count({ where: { attemptId, kind: 'recheck' } })

            if (savedChecks + checks.length > MAX_LOCATION_RECHECK_ROWS_PER_ATTEMPT)
                throw new AppError(HttpStatus.TOO_MANY_REQUESTS, 'TOO_MANY_REQUESTS', 'Too many location rechecks for this attempt.')

            ownership.assertOwnership(attemptId, auth.userId, proof)
            const createdChecks = await Promise.all(checks.map((data) => tx.locationCheck.create({ data })))

            if (!confirmedOutside)
                return {createdChecks , outOfAreaResult : null}

            await this.attemptTransitions.lock(tx, attemptId, 'OUT_OF_AREA', null)

            const outOfAreaResult = await this.integrityService.recordOutOfArea(tx, attemptId)

            return {createdChecks , outOfAreaResult}
        })

        const overallPassed = createdChecks.every((c) => c.passed)

        const failedReasons = createdChecks
            .filter((c) => !c.passed && c.failureReason)
            .map((c) => c.failureReason!)

        const errorMessage = overallPassed ? null : failedReasons.join('; ')

        const formattedChecks: LocationCheckResponse[] = this.CheckToResponse(createdChecks)

        if (outOfAreaResult)
        {
            this.events.emit(INTEGRITY_ALERT, outOfAreaResult.alert)
            outOfAreaResult.send?.()
        }

        return {
            passed: overallPassed,
            checks: formattedChecks,
            errorMessage,
        }

}

    CheckToResponse(checks : LocationCheck[]) :  LocationCheckResponse[]
    {
       return checks.map((c) => ({
            id: c.id,
            attemptId: c.attemptId,
            examId: c.examId,
            method: c.method,
            kind: c.kind,
            passed: c.passed,
            distanceM: c.distanceM,
            accuracyM: c.accuracyM,
            failureReason: c.failureReason,
            checkedAt: c.checkedAt?.toISOString()

        }))

    }
}

function coordinate(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value).toDecimalPlaces(6, Prisma.Decimal.ROUND_HALF_UP)
}

function toResponse(rule: LocationRuleRow): LocationRuleResponse {
  return {
    id: rule.id,
    examId: rule.examId,
    mapEnabled: rule.mapEnabled,
    centerLat: rule.centerLat?.toNumber() ?? null,
    centerLng: rule.centerLng?.toNumber() ?? null,
    radiusM: rule.radiusM,
    networkEnabled: rule.networkEnabled,
    ipRanges: rule.ipRanges,
    roomCodeEnabled: rule.roomCodeEnabled,
    createdAt: rule.createdAt.toISOString(),
    updatedAt: rule.updatedAt.toISOString(),
  }
}

function examNotFound(): AppError {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
}

function assertInitialLocationWindow(exam: Parameters<typeof examEntryAvailability>[0], now: Date) {
    const availability = examEntryAvailability(exam, now)
    if (availability === 'before_lobby' && exam.windowStartsAt) {
        const opens = new Intl.DateTimeFormat('en-GB', {
            dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
        }).format(lobbyOpensAt(exam.windowStartsAt))
        throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', `The exam lobby opens on ${opens} UTC. Try again then.`)
    }
    if (availability !== 'lobby' && availability !== 'start') {
        throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'The time to join this exam has passed. Contact your teacher if you need help.')
    }
}
