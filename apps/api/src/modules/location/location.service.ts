import { HttpStatus, Injectable } from "@nestjs/common";
import { ExamAccessInfo, ExamsService } from "../exams/exams.service";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../access-control/audit.service";
import { LocationCheckResponse, LocationRuleResponse, LocationVerificationResult, RoomCodeResponse,} from "@evalune/contracts";
import { AppError } from "../../common/errors/app-error";
import { AuthContext } from "../access-control/auth-context";
import { LocationCheck, LocationRule, Prisma } from "../../generated/prisma/client";
import { randomBytes } from "crypto";
import { UpdateLocationRuleRequestDto } from "./dto/update-location-rule.dto";
import { generateRoomCode, ROOM_CODE_PERIOD_SECONDS, verifyRoomCode } from "./utils/room-code.utils";
import { LocationCheckRequestDto, LocationRecheckRequestDto } from "./dto/location-check.dto";
import { evaluateGeofence } from "./utils/geo-distance.util";
import { evaluateNetworkCheck } from "./utils/ip-match.util";
import { buildLocationChecks } from "./utils/build-location-checks";
import { LocationCheckAttempt } from "./interface/interfaces";


@Injectable()
export class LocationService
{
    constructor (private readonly examservice  : ExamsService , private readonly prisma: PrismaService, private readonly auditService: AuditService,) {}

    async getRule(examId: string): Promise<LocationRuleResponse | null>
    {
        const rule = await this.prisma.locationRule.findUnique({
            where: { examId },
         })
        if (!rule) return null
        return this.toResponse(rule)
  }

    async updateLocationRule(exam : ExamAccessInfo, dto : UpdateLocationRuleRequestDto , auth : AuthContext) : Promise<LocationRuleResponse | null>
    {
        if (exam.status !== 'draft')
            throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Location rule can only be modified while the exam is in draft status.',)
        if (!dto.mapEnabled && !dto.networkEnabled && !dto.roomCodeEnabled)
            throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'At least one location verification method (map, school network, or room code) must be enabled.')

        if (dto.mapEnabled && (dto.centerLat == null  || dto.centerLng == null || dto.radiusM == null)) // avoid the !0 trap with checking null
            throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'centerLat, centerLng and radiusM are required when mapEnabled is true.')

        if (dto.networkEnabled)
            if (!dto.ipRanges || dto.ipRanges.length === 0)
                throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'At least one IP range is required when networkEnabled is true.',)

        const centerLat = dto.mapEnabled ? dto.centerLat! : null
        const centerLng = dto.mapEnabled ? dto.centerLng! : null
        const radiusM = dto.mapEnabled ? dto.radiusM! : null
        const ipRanges = dto.networkEnabled && dto.ipRanges ? dto.ipRanges : []

        let roomCodeSecret: string | null = null
        if (dto.roomCodeEnabled)
        {
            let exist = await this.prisma.locationRule.findUnique(
                {
                    where : {examId : exam.id} ,
                    select : { roomCodeSecret : true}
                })
           roomCodeSecret = exist?.roomCodeSecret ?  exist.roomCodeSecret : randomBytes(32).toString('hex');
        }

        const res = await this.prisma.locationRule.upsert({
            where : {examId : exam.id},

            create : {
                examId : exam.id,
                centerLat,
                centerLng,
                radiusM,
                ipRanges,
                roomCodeEnabled : dto.roomCodeEnabled,
                mapEnabled : dto.mapEnabled,
                networkEnabled : dto.networkEnabled,
                roomCodeSecret
            },
            update : {
                centerLat,
                centerLng,
                radiusM,
                ipRanges,
                roomCodeEnabled : dto.roomCodeEnabled,
                mapEnabled : dto.mapEnabled,
                networkEnabled : dto.networkEnabled,
                roomCodeSecret
            }
        })
        await this.auditService.record(null,
        {
            actorId: auth.userId,
            action: 'exam.location_rule_updated',
            targetType: 'exam',
            targetId: exam.id,
            details: {
                mapEnabled: res.mapEnabled,
                networkEnabled: res.networkEnabled,
                roomCodeEnabled: res.roomCodeEnabled,
                },
        })


        return this.toResponse(res)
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
                        _count: { select: { invitations: true } },
                        attempts: { select: { status: true } },
                    },
                }
            },
        })

         if (!rule || !rule.roomCodeEnabled || !rule.roomCodeSecret)
            throw new AppError(HttpStatus.BAD_REQUEST, 'BAD_REQUEST','Room code verification is not enabled for this exam.',)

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
                include : {locationChecks : true , exam : {select : {id : true , locationRule : true , type : true} } } ,
            },)

        if (!attempt || attempt.studentId !== auth.userId) throw new AppError(HttpStatus.NOT_FOUND , 'NOT_FOUND' , "Attempt not found !")

        if (attempt.status !==  'invited') throw new AppError(HttpStatus.CONFLICT , 'CONFLICT' , 'The initial location check is only available while the attempt is in the lobby.')

        const rule = attempt.exam.locationRule

        if (!rule || (!rule.mapEnabled && !rule.networkEnabled && !rule.roomCodeEnabled) || attempt.exam.type === 'remote')
            return { passed: true, checks: [] }

        const howManyChecks = (rule.mapEnabled ? 1 : 0) + (rule.networkEnabled ? 1 : 0) + (rule.roomCodeEnabled ? 1 : 0)
        const checks : Prisma.LocationCheckUncheckedCreateInput[] = buildLocationChecks(attempt , dto , clientIp, 'initial' )
         if (checks.length !== howManyChecks)
            throw new AppError(HttpStatus.BAD_REQUEST, 'BAD_REQUEST', 'The exam’s map verification is misconfigured.',)
        const createdChecks = await this.prisma.$transaction(
                             checks.map((data) => this.prisma.locationCheck.create({ data }))
                            )

        const overallPassed = createdChecks.every((c) => c.passed)

        const failedReasons = createdChecks
            .filter((c) => !c.passed && c.failureReason)
            .map((c) => c.failureReason!)
            
         const errorMessage = overallPassed ? null : failedReasons.join('; ')

         const formattedChecks: LocationCheckResponse[] = this.CheckToResponse(createdChecks)

        return {
                passed: overallPassed,
                checks: formattedChecks,
                errorMessage: overallPassed ? null : errorMessage,
                }
    }


async recheckAttemptLocation(attemptId: string, dto: LocationRecheckRequestDto, clientIp: string, auth: AuthContext,): Promise<LocationVerificationResult>
{
    if (!attemptId || !clientIp)
        throw new AppError(HttpStatus.BAD_REQUEST , 'BAD_REQUEST' , 'bad request !')

    const attempt = await this.prisma.attempt.findUnique(
            {
                where : {id : attemptId , studentId : auth.userId},
                include : {locationChecks : true , exam : {select : {id : true , locationRule : true , type : true} } } ,
            },)

    if (!attempt || attempt.studentId !== auth.userId)  throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found!')

    if (attempt.status !== 'in_progress') throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Location recheck is only allowed while attempt is in progress.',)


    const rule = attempt.exam.locationRule

    if (!rule  || attempt.exam.type === 'remote' || (!rule.mapEnabled && !rule.networkEnabled))
        return {passed : true , checks : []}

    const howManyChecks = (rule.mapEnabled ? 1 : 0) + (rule.networkEnabled ? 1 : 0) + (rule.roomCodeEnabled ? 1 : 0)
    const checks  = buildLocationChecks(attempt , dto , clientIp, 'recheck')

    if (checks.length !== howManyChecks - (rule.roomCodeEnabled ? 1 : 0)) // room code is not checked on recheck
        throw new AppError(HttpStatus.BAD_REQUEST, 'BAD_REQUEST', 'The exam’s map verification is misconfigured.',)

     const createdChecks = await this.prisma.$transaction(
            checks.map((data) => this.prisma.locationCheck.create({ data })),
        )
        const overallPassed = createdChecks.every((c) => c.passed)
        const failedReasons = createdChecks
            .filter((c) => !c.passed && c.failureReason)
            .map((c) => c.failureReason!)
        const errorMessage = overallPassed ? null : failedReasons.join('; ')
        const formattedChecks: LocationCheckResponse[] = this.CheckToResponse(createdChecks)
        
        // if (kind === 'recheck' && !overallPassed)
        //     lock() // memeber 2 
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




    private toResponse(rule: LocationRule): LocationRuleResponse {
    return {
      id: rule.id,
      examId: rule.examId,
      mapEnabled: rule.mapEnabled,
      centerLat: rule.centerLat !== null ? Number(rule.centerLat) : null,
      centerLng: rule.centerLng !== null ? Number(rule.centerLng) : null,
      radiusM: rule.radiusM,
      networkEnabled: rule.networkEnabled,
      ipRanges: rule.ipRanges,
      roomCodeEnabled: rule.roomCodeEnabled,
      createdAt: rule.createdAt.toISOString(),
      updatedAt: rule.updatedAt.toISOString(),
    }
  }
}
