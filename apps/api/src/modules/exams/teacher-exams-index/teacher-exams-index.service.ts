import { HttpStatus, Injectable } from '@nestjs/common'
import type { TeacherExamListResponse } from '@evalune/contracts'
import { AppError } from '../../../common/errors/app-error'
import { escapeLike } from '../../../common/search/escape-like'
import { Prisma } from '../../../generated/prisma/client'
import { PrismaService } from '../../../prisma/prisma.service'
import { organizationNotFound } from '../../organizations/organization-errors'
import { OrganizationsService } from '../../organizations/organizations.service'
import { UsersService } from '../../users/users.service'
import { TeacherExamListQueryDto } from '../dto/teacher-exam-list-query.dto'

const teacherExamListSelect = {
  id: true,
  title: true,
  group: true,
  status: true,
  type: true,
  windowStartsAt: true,
  ownerId: true,
  _count: {
    select: {
      examQuestions: true,
      attempts: { where: { submittedAt: { not: null } } },
      invitations: {
        where: { status: { in: ['invited', 'opened', 'pending_approval', 'joined'] } },
      },
    },
  },
} satisfies Prisma.ExamSelect

type TeacherExamListRow = Prisma.ExamGetPayload<{ select: typeof teacherExamListSelect }>

@Injectable()
export class TeacherExamsIndexService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly users: UsersService,
  ) {}

  async list(
    organizationId: string,
    userId: string,
    query: TeacherExamListQueryDto,
  ): Promise<TeacherExamListResponse> {
    const where = buildWhere(organizationId, userId, query)
    const skip = (query.page - 1) * query.pageSize
    return this.prisma.$transaction(async (tx) => {
      const membership = await this.organizations.getMembership(organizationId, userId, tx)
      if (!membership) throw organizationNotFound()

      const rows = await tx.exam.findMany({
        where,
        skip,
        take: query.pageSize,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        select: teacherExamListSelect,
      })
      const total = await tx.exam.count({ where })
      const ownerIds = [...new Set(rows.map(({ ownerId }) => ownerId))]
      const ownerSummaries = await this.users.getSummaries(ownerIds, tx)
      const ownerNames = new Map(ownerSummaries.map(({ id, name }) => [id, name]))

      return {
        items: rows.map((row) => toTeacherExamListItem(row, ownerNames)),
        meta: {
          page: query.page,
          pageSize: query.pageSize,
          total,
          pageCount: Math.ceil(total / query.pageSize) || 1,
        },
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
  }
}

function buildWhere(
  organizationId: string,
  ownerId: string,
  query: TeacherExamListQueryDto,
): Prisma.ExamWhereInput {
  const search = query.q?.trim()
  const escapedSearch = search ? escapeLike(search) : undefined

  return {
    organizationId,
    ownerId,
    archivedAt: null,
    ...(query.status && { status: query.status }),
    ...(query.type && { type: query.type }),
    ...(escapedSearch && {
      OR: [
        { title: { contains: escapedSearch, mode: 'insensitive' } },
        { group: { contains: escapedSearch, mode: 'insensitive' } },
      ],
    }),
  }
}

function toTeacherExamListItem(
  row: TeacherExamListRow,
  ownerNames: ReadonlyMap<string, string>,
): TeacherExamListResponse['items'][number] {
  const ownerName = ownerNames.get(row.ownerId)
  if (ownerName === undefined) {
    throw new AppError(HttpStatus.INTERNAL_SERVER_ERROR, 'INTERNAL_ERROR', 'Exam owner details could not be loaded.')
  }

  return {
    id: row.id,
    title: row.title,
    group: row.group,
    status: row.status,
    type: row.type,
    windowStartsAt: row.windowStartsAt?.toISOString() ?? null,
    owner: { id: row.ownerId, name: ownerName },
    questionCount: row._count.examQuestions,
    submittedAttemptCount: row._count.attempts,
    eligibleInvitationCount: row._count.invitations,
  }
}
