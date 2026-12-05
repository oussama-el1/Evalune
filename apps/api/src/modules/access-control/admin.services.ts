import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "./audit.service";
import { UsersService } from "../users/users.service";
import { QueryAdminExamsDto } from "./dto/query-admin-exams.dto";
import { AdminActiveSessionsResponse, AdminExamsPageResponse, AdminIntegrityCasesPageResponse, AdminOrgActiveSessions, AttemptStatus } from "@evalune/contracts";
import { Prisma } from "../../generated/prisma/client";
import { QueryAdminIntegrityCasesDto } from "./dto/query-admin-integrity-cases.dto";
import { ALERT_EVENT_FILTER } from '../integrity/utils/integrity-event-rules'
import { AdminUsersService } from "../users/admin-users.services";
import { ModuleRef } from '@nestjs/core'
import { ExamsService } from '../exams/exams.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { OrganizationsService } from '../organizations/organizations.service'

function formatAuditTime(iso: string): string {
    const d = new Date(iso)
    const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' })
    return `${date} · ${time}`
}





@Injectable()
export class AdminService {
    constructor(
    private readonly prisma: PrismaService,
    private auditservice: AuditService,
    private usersservice: UsersService,
    private adminUsersService: AdminUsersService,
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
    private readonly moduleRef: ModuleRef
) {}

private examSessions(): ExamSessionsService
{
    return this.moduleRef.get(ExamSessionsService, {strict : false}) // with strict: false, it will return the instance even if it's not in the current module's providers
}
    async getUserById(userId: string) {
        const user = await this.adminUsersService.adminGet(userId)
        const audit = await this.auditservice.list({ targetId: userId, page: 1, pageSize: 5 })

        return {
            ...user,
            activity: audit.items.map((a) => ({ timestamp: a.createdAt, text: a.action })),
        }
    }


    async listAdminExams(query: QueryAdminExamsDto): Promise<AdminExamsPageResponse>
    {
        const where: Prisma.ExamWhereInput = {}

        if (query.status)
            where.status = query.status

        if (query.type)
            where.type = query.type

        const search = query.q?.trim()
        const matchingOwnerIds = search ? await this.usersservice.findIdsByName(search) : undefined // find user IDs whose name matches the search query

        const {items, meta} = await this.exams.listAdminExams({...query, matchingOwnerIds}) // fetch exams with pagination and filtering
        const examIds = items.map((exam) => exam.id)

        const ownerIds = [...new Set(items.map((exam) => exam.ownerId))] // skip duplicates by using a Set, then convert back to an array
        
        const [attemptCounts, owners] = await Promise.all([this.examSessions().adminAttemptCounts(examIds), this.usersservice.getSummaries(ownerIds)])

        const ownerNames = new Map(owners.map((owner) => [owner.id, owner.name])) 
         return {
                items: items.map((exam) => ({
                    id: exam.id,
                    title: exam.title,
                    owner: ownerNames.get(exam.ownerId) ?? 'Unknown',
                    type: exam.type,
                    students: attemptCounts.get(exam.id) ?? 0,
                    status: exam.status,
                    createdAt: exam.createdAt,
                })),
        meta,
        }
    }



async getAdminActiveSessions(): Promise<AdminActiveSessionsResponse>
{
    const { liveAttempts, disconnected, locked, byExam: examCounts } = await this.examSessions().adminLiveAttemptStats()

    const examIds = Array.from(examCounts.keys())

    const examOrganizations = await this.exams.organizationIdsForExams(examIds)

    const organizationIds = [...new Set(examOrganizations.values())]

    const organizationNames = await this.organizations.getNames(organizationIds)

    const orgMap = new Map<string, AdminOrgActiveSessions>()

    for (const [examId, organizationId] of examOrganizations)
    {
        const orgExist = orgMap.get(organizationId)

        const examcount = examCounts.get(examId) ?? 0

        if (orgExist)
            orgExist.liveCount += examcount
        else
        {
            orgMap.set(organizationId, {
                organizationId,
                organizationName: organizationNames.get(organizationId) ?? 'Unknown',
                liveCount: examcount,
            })
        }
    }

    const byOrganization = Array.from(orgMap.values()).sort(
        (a, b) => b.liveCount - a.liveCount,
    )

    return {
        liveAttempts,
        disconnected,
        locked,
        heartbeatP95Ms: null,
        byOrganization,
    }
}


    async listAdminIntegrity(query: QueryAdminIntegrityCasesDto): Promise<AdminIntegrityCasesPageResponse> {
        const where: Prisma.IntegrityCaseWhereInput = {
            escalatedToAdminAt: { not: null },
        }
        if (query.status) {
            where.status = query.status
        }
        const skip = (query.page - 1) * query.pageSize
        const [cases, total] = await Promise.all([
            this.prisma.integrityCase.findMany({
                where,
                skip,
                take: query.pageSize,
                orderBy: [{ status: 'asc' }, { escalatedToAdminAt: 'desc' }],
                select: {
                    id: true,
                    source: true,
                    status: true,
                    escalatedToAdminAt: true,
                    createdAt: true,
                    exam: {
                        select: {
                            title: true,
                            organization: {
                                select: { id: true, name: true },
                            },
                        },
                    },
                    similarityPair: {
                        select: { score: true },
                    },
                    attempt: {
                        select: {
                            _count: {
                                select: { integrityEvents: { where: ALERT_EVENT_FILTER } },
                            },
                        },
                    },
                },
            }),
            this.prisma.integrityCase.count({ where }),
        ])
        return {
            items: cases.map((item) => {
                let detail: string
                if (item.source === 'similarity') {
                    const pct = item.similarityPair
                        ? ` · ${Math.round(Number(item.similarityPair.score) * 100)}% match`
                        : ''
                    detail = `SIMILAR_ANSWERS · ${item.exam.title}${pct}`
                } else {
                    const alertCount = item.attempt._count.integrityEvents
                    detail = `Manual escalation · ${item.exam.title} · ${alertCount} ${alertCount === 1 ? 'alert' : 'alerts'}`
                }
                return {
                    id: item.id,
                    organizationId: item.exam.organization.id,
                    organizationName: item.exam.organization.name,
                    examTitle: item.exam.title,
                    source: item.source,
                    status: item.status,
                    detail,
                    escalatedAt: (item.escalatedToAdminAt ?? item.createdAt).toISOString(),
                }
            }),
            meta: {
                page: query.page,
                pageSize: query.pageSize,
                total,
                pageCount: Math.max(1, Math.ceil(total / query.pageSize)),
            },
        }
    }
}
