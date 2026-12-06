import { Injectable } from "@nestjs/common";
import { ModuleRef } from '@nestjs/core'
import { ExamsService } from '../exams/exams.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "./audit.service";
import { UsersService } from "../users/users.service";
import { QueryAdminExamsDto } from "./dto/query-admin-exams.dto";
import { AdminActiveSessionsResponse, AdminExamsPageResponse, AdminIntegrityCasesPageResponse, AdminOrgActiveSessions } from "@evalune/contracts";
import { Prisma } from "../../generated/prisma/client";
import { QueryAdminIntegrityCasesDto } from "./dto/query-admin-integrity-cases.dto";
import { AdminUsersService } from "../users/admin-users.services";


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
        private readonly auditservice: AuditService,
        private readonly usersservice: UsersService,
        private readonly adminUsersService: AdminUsersService,
        private readonly exams: ExamsService,
        private readonly organizations: OrganizationsService,
        private readonly moduleRef: ModuleRef,
    ) {}

    private examSessions(): ExamSessionsService {
        return this.moduleRef.get(ExamSessionsService, { strict: false })
    }

    async getUserById(userId: string) {
        const user = await this.adminUsersService.adminGet(userId)
        const audit = await this.auditservice.list({ targetId: userId, page: 1, pageSize: 5 })

        return {
            ...user,
            activity: audit.items.map((a) => ({ timestamp: a.createdAt, text: a.action })),
        }
    }


    async listAdminExams(query: QueryAdminExamsDto): Promise<AdminExamsPageResponse> {
        const search = query.q?.trim()
        const matchingOwnerIds = search ? await this.usersservice.findIdsByName(search) : undefined
        const { items, meta } = await this.exams.listAdminExams({ ...query, matchingOwnerIds })
        const [counts, owners] = await Promise.all([
            this.examSessions().adminAttemptCounts(items.map(exam => exam.id)),
            this.usersservice.getSummaries([...new Set(items.map(exam => exam.ownerId))]),
        ])
        const names = new Map(owners.map(owner => [owner.id, owner.name]))
        return {
            items: items.map(({ ownerId, ...exam }) => ({
                ...exam, owner: names.get(ownerId) ?? 'Unknown', students: counts.get(exam.id) ?? 0,
            })),
            meta,
        }
    }

    async getAdminActiveSessions(): Promise<AdminActiveSessionsResponse> {
        const { liveAttempts, disconnected, locked, byExam } = await this.examSessions().adminLiveAttemptStats()
        const examOrganizations = await this.exams.organizationIdsForExams([...byExam.keys()])
        const organizationNames = await this.organizations.getNames([...new Set(examOrganizations.values())])
        const totals = new Map<string, number>()
        for (const [examId, organizationId] of examOrganizations) {
            totals.set(organizationId, (totals.get(organizationId) ?? 0) + (byExam.get(examId) ?? 0))
        }
        const byOrganization: AdminOrgActiveSessions[] = [...totals].map(([organizationId, liveCount]) => ({
            organizationId, organizationName: organizationNames.get(organizationId) ?? 'Unknown', liveCount,
        }))
        byOrganization.sort((a, b) => b.liveCount - a.liveCount)
        return { liveAttempts, disconnected, locked, heartbeatP95Ms: null, byOrganization }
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
                    examId: true,
                    attemptId: true,
                    similarityPair: {
                        select: { score: true },
                    },
                },
            }),
            this.prisma.integrityCase.count({ where }),
        ])
        const attemptIds = [...new Set(cases.filter(item => item.source !== 'similarity').map(item => item.attemptId))]
        const [labels, alertGroups] = await Promise.all([
            this.exams.adminExamLabels([...new Set(cases.map(item => item.examId))]),
            attemptIds.length ? this.prisma.integrityEvent.groupBy({
                by: ['attemptId'], where: { attemptId: { in: attemptIds } }, _count: { _all: true },
            }) : [],
        ])
        const organizationNames = await this.organizations.getNames([...new Set([...labels.values()].map(exam => exam.organizationId))])
        const alertCounts = new Map(alertGroups.map(group => [group.attemptId, group._count._all]))
        return {
            items: cases.map((item) => {
                // Case rows retain a required, restrictive FK to their Exam.
                const exam = labels.get(item.examId)!
                let detail: string
                if (item.source === 'similarity') {
                    const pct = item.similarityPair
                        ? ` · ${Math.round(Number(item.similarityPair.score) * 100)}% match`
                        : ''
                    detail = `SIMILAR_ANSWERS · ${exam.title}${pct}`
                } else {
                    const alertCount = alertCounts.get(item.attemptId) ?? 0
                    detail = `Manual escalation · ${exam.title} · ${alertCount} ${alertCount === 1 ? 'alert' : 'alerts'}`
                }
                return {
                    id: item.id,
                    organizationId: exam.organizationId,
                    organizationName: organizationNames.get(exam.organizationId) ?? 'Unknown',
                    examTitle: exam.title,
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
