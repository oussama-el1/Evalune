import { HttpStatus, Injectable } from "@nestjs/common";
import { ExamAccessInfo, ExamsService } from "../exams/exams.service";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../access-control/audit.service";
import { LocationRuleResponse,} from "@evalune/contracts";
import { AppError } from "../../common/errors/app-error";
import { AuthContext } from "../access-control/auth-context";
import { LocationRule } from "../../generated/prisma/client";
import { randomBytes } from "crypto";
import { UpdateLocationRuleRequestDto } from "./dto/update-location-rule.dto";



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

        let exist;
        let roomCodeSecret: string | null = null
        if (dto.roomCodeEnabled)
        {
            exist = await this.prisma.locationRule.findUnique(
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
