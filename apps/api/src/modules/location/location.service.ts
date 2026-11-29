import { randomBytes } from 'node:crypto'
import { HttpStatus, Injectable } from '@nestjs/common'
import type { GetLocationRuleResponse, LocationRuleResponse, UpdateLocationRule } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import type { AuthContext } from '../access-control/auth-context'
import { AuditService } from '../access-control/audit.service'
import { ExamsService, type ExamAccessInfo } from '../exams/exams.service'
import { OrganizationsService } from '../organizations/organizations.service'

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
  ) {}

  async getRule(examId: string): Promise<GetLocationRuleResponse> {
    const rule = await this.prisma.locationRule.findUnique({ where: { examId }, select: responseSelect })
    return rule ? toResponse(rule) : null
  }

  async updateLocationRule(
    exam: ExamAccessInfo,
    input: UpdateLocationRule,
    auth: AuthContext,
  ): Promise<LocationRuleResponse> {
    if (auth.role !== 'teacher') {
      throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', "You don't have permission to access this resource.")
    }
    if (exam.ownerId !== auth.userId) throw examNotFound()

    const examId = exam.id
    const organizationId = exam.organizationId
    return this.prisma.$transaction(async (tx) => {
      if (!(await this.organizations.getMembership(organizationId, auth.userId, tx))) throw examNotFound()
      await this.organizations.requireWritable(organizationId, tx)
      await this.exams.claimOnSiteDraftLocationUpdate(tx, examId, auth.userId, organizationId)

      let roomCodeSecret: string | null = null
      if (input.roomCodeEnabled) {
        const existing = await tx.locationRule.findUnique({
          where: { examId },
          select: { roomCodeSecret: true },
        })
        roomCodeSecret = existing?.roomCodeSecret ?? randomBytes(32).toString('hex')
      }

      const data = {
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
