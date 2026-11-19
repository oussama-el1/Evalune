import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "./audit.service";
import { UsersService } from "../users/users.service";
import { QueryAdminExamsDto } from "./dto/query-admin-exams.dto";
import { AdminActiveSessionsResponse, AdminExamsPageResponse, AdminIntegrityCasesPageResponse, AdminOrgActiveSessions, AttemptStatus } from "@evalune/contracts";
import { Prisma } from "../../generated/prisma/client";
import { QueryAdminIntegrityCasesDto } from "./dto/query-admin-integrity-cases.dto";
import { AdminUsersService } from "../users/admin-users-services";


 function formatAuditTime(iso: string): string {
  const d = new Date(iso)
  const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' })
  return `${date} · ${time}`
}





@Injectable()
export class  AdminService
{
    constructor(private readonly prisma : PrismaService , private auditservice : AuditService , private usersservice : UsersService , private adminUsersService : AdminUsersService ){}

    async getUserById(userId : string)
    {
        const user = await this.adminUsersService.adminGet(userId)
        const audit = await this.auditservice.list({ targetId: userId, page: 1, pageSize: 5 })

        return { ...user ,
            activity: audit.items.map((a) => ({ timestamp: a.createdAt, text: a.action })),
        }
    }


   async  listAdminExams(query : QueryAdminExamsDto) :  Promise<AdminExamsPageResponse>
   {
        const where : Prisma.ExamWhereInput = {}

        if (query.status)
            where.status = query.status

        if (query.type)
            where.type = query.type

        const search = query.q?.trim()
        if (search)
            where.OR = [
            { title: { contains: search, mode: 'insensitive' } },
            { owner: { name: { contains: search, mode: 'insensitive' } } },]

        const skip = (query.page - 1) * query.pageSize;
        const [exams, total] = await Promise.all([
             this.prisma.exam.findMany({
                where ,
                skip,
                take : query.pageSize,
                orderBy : {createdAt : 'desc'} ,
                select : {  id : true , title : true , type : true , status : true , createdAt : true , owner : {select : {name : true}} ,
                            _count : {
                                select : { attempts : true},
                            }}
            }),
             this.prisma.exam.count({where})
        ])
        return {
            items: exams.map((exam) => ({
            id: exam.id,
            title: exam.title,
            owner: exam.owner.name,
            type: exam.type,
            students: exam._count.attempts,
            status: exam.status,
            createdAt: exam.createdAt.toISOString(),
            })),
            meta: {
            page: query.page,
            pageSize: query.pageSize,
            total,
            pageCount: Math.max(1, Math.ceil(total / query.pageSize)),
            },
        }
        }



    async getAdminActiveSessions(): Promise<AdminActiveSessionsResponse>
        {

            const LIVE_ATTEMPT_STATUSES: AttemptStatus[] = [
                                                            'in_progress',
                                                            'disconnected',
                                                            'locked',]
            const grouped  = await this.prisma.attempt.groupBy(
                {
                    by : ['examId' , 'status'],
                    where : { status  : { in : LIVE_ATTEMPT_STATUSES } },
                    _count : { id : true } // COUNT(id)
                })
            let liveAttempts = 0
            let disconnected = 0
            let locked = 0

            const examCounts = new Map<string, number>()
            for (const row of grouped)
            {
                const count = row._count.id;
                liveAttempts +=count;

                if (row.status === 'disconnected') disconnected += count
                if (row.status === 'locked') locked += count
                examCounts.set(row.examId , (examCounts.get(row.examId) ?? 0) + count)
            }
            const examIds = Array.from(examCounts.keys())
            if (examIds.length === 0) {
                return {
                liveAttempts: 0,
                disconnected: 0,
                locked: 0,
                heartbeatP95Ms: null,
                byOrganization: [],
                }
            }
            // Query 2: map each active examId to its organization
            const exams = await this.prisma.exam.findMany({
                where: { id: { in: examIds } },
                select: {
                id: true,
                organization: {
                    select: { id: true, name: true },
                },
                },
            })

            const orgMap = new Map<string , AdminOrgActiveSessions>()

            for (const exam of exams)
            {
                const orgExist = orgMap.get(exam.organization.id);
                const examcount = examCounts.get(exam.id) ?? 0

                if (orgExist)
                    orgExist.liveCount += examcount
                else
                {
                    orgMap.set(exam.organization.id , {
                        organizationId: exam.organization.id,
                            organizationName: exam.organization.name,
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


    async listAdminIntegrity(query : QueryAdminIntegrityCasesDto) : Promise<AdminIntegrityCasesPageResponse>
    {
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
                    select: { integrityEvents: true },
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
