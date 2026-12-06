import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { Prisma } from '../../generated/prisma/client'

import { QueryAuditEventsDto } from "./dto/query-audit-events.dto";
import { isUUID } from "class-validator";




interface RecordAuditEventInput
{
    actorId?: string | null;
    action: string;
    targetType: string;
    targetId?: string | null;
    organizationId?: string | null;
    details?: Prisma.InputJsonValue ;
    ip?: string | null;
}

@Injectable()
export class AuditService
{
    constructor(private readonly prisma : PrismaService){}

    async record(tx: Prisma.TransactionClient | null | undefined, input: RecordAuditEventInput)
    {
        const client = tx ? tx : this.prisma;
        let  details ;

        if (input.targetType.toLowerCase() === 'user')
        {
            const [actor , target] = await Promise.all([
                client.user.findUnique({
                    where : {id : input.actorId ?? undefined} ,
                    select : { name : true , role : true}
                }),
                client.user.findUnique({
                    where : {id : input.targetId ?? undefined} ,
                    select : { name : true , role : true}
                })
            ])
            details = {...(input.details as any), "actorName" : actor?.name , "targetName" : target?.name , "targetRole" : target?.role }
        }
        else if (input.targetType.toLowerCase() === 'exam')
            {
                const [actor, target] = await Promise.all([
                    input.actorId ? client.user.findUnique({ where: { id: input.actorId }, select: { name: true }}): null,

                    input.targetId ? client.exam.findUnique({ where: { id: input.targetId }, select: { title: true }}) : null
                ])

                details = { ...(input.details as object), actorName: actor?.name, targetName: target?.title}
            }

        return await client.auditEvent.create(
            {
                data : {
                    actorId : input.actorId ,
                    action : input.action ,
                    targetType :  input.targetType ,
                    organizationId : input.organizationId ,
                    targetId : input.targetId,
                    details : details ? details : input.details,
                    ip : input.ip

                },
                select :
                {
                    id : true
                }
            }
        )
    }

    async list (query : QueryAuditEventsDto)
    {
        const skip = (query.page - 1) * query.pageSize
        const take = query.pageSize
        const where : Prisma.AuditEventWhereInput = {}
        const createdAt : Prisma.DateTimeFilter<'AuditEvent'> = {}
        const search = query?.q?.trim()


        if (query.actorId) where.actorId = query.actorId
        if (query.action) where.action = query.action
        if (query.targetId) where.targetId = query.targetId
        if (query.organizationId) where.organizationId = query.organizationId
        if (query.targetType) where.targetType = query.targetType

        if (query.from || query.to)
            {
                if (query?.from)
                    createdAt.gte =new Date (query.from);
                if (query?.to)
                    createdAt.lte = new Date (query.to);
                where.createdAt = createdAt
            }

        if (search)
        {
            where.OR = [
                {
                    action : {contains : search , mode : 'insensitive'}
                },
                {
                    targetType : {contains : search , mode : 'insensitive'}
                },
                {
                     targetId : {contains : search , mode : 'insensitive'}
                },
                {
                    actor : {name : {contains : search , mode : 'insensitive'}}
                },
                {
                     details: {
                                    path: ['targetName'],
                                    string_contains: search,
                                    mode: 'insensitive'
                            }
                }
            ]
            if (isUUID(search))
                {
                    where.OR.push({
                        id: { equals: search },
                        actorId: { equals: search },
                        targetId: { equals: search },
                        organizationId: { equals: search },              
                    })
                }
        }

        const [rows , total] = await Promise.all(
            [
                this.prisma.auditEvent.findMany(
                    {
                       where ,
                       orderBy :  [{ createdAt: 'desc' },{ id: 'desc' }],
                       skip,
                       take,
                       include :
                       {
                            actor : { select : { name : true} }
                       }
                    }
                ),
                this.prisma.auditEvent.count({where}),
            ])

        const items = rows.map((it) => (
            {
                actorN : it.actor?.name,
                id: it.id,
                actorId: it.actorId,
                action: it.action,
                targetType: it.targetType,
                targetId: it.targetId,
                organizationId: it.organizationId,
                details: it.details,
                ip: it.ip,
                createdAt: it.createdAt.toISOString(),
            }
        ))

        return {
            items ,
            meta : {
                page : query.page,
                pageSize : query.pageSize ,
                total ,
                pageCount : Math.ceil(total / query.pageSize)

            }
        }
    }
}
