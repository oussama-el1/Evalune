import { HttpStatus, Injectable } from '@nestjs/common'
import { TeacherExamSort, type TeacherExamListResponse } from '@evalune/contracts'
import { AppError } from '../../../common/errors/app-error'
import { escapeLike } from '../../../common/search/escape-like'
import { Prisma } from '../../../generated/prisma/client'
import { PrismaService } from '../../../prisma/prisma.service'
import { ExamSessionsService } from '../../exam-sessions/exam-sessions.service'
import { InvitationsService } from '../../invitations/invitations.service'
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
  _count: { select: { examQuestions: true } },
} satisfies Prisma.ExamSelect

type TeacherExamListRow = Prisma.ExamGetPayload<{ select: typeof teacherExamListSelect }>

type ExamCounts = {
  ownerNames: ReadonlyMap<string, string>
  submitted: ReadonlyMap<string, number>
  eligible: ReadonlyMap<string, number>
}

/** "É" sorts with "E", case is ignored, and "Exam 2" comes before "Exam 10". */
const titleOrder = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

@Injectable()
export class TeacherExamsIndexService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly users: UsersService,
    private readonly invitations: InvitationsService,
    private readonly sessions: ExamSessionsService,
  ) {}

  async list(
    organizationId: string,
    userId: string,
    query: TeacherExamListQueryDto,
  ): Promise<TeacherExamListResponse> {
    const where = buildWhere(organizationId, userId, query)
    return this.prisma.$transaction(async (tx) => {
      const membership = await this.organizations.getMembership(organizationId, userId, tx)
      if (!membership) throw organizationNotFound()

      const { rows, total } = query.sort === TeacherExamSort.title
        ? await readPageByTitle(tx, where, query)
        : await readPageByNewest(tx, where, query)
      const ids = rows.map(({ id }) => id)
      const ownerIds = [...new Set(rows.map(({ ownerId }) => ownerId))]
      const counts: ExamCounts = {
        ownerNames: new Map((await this.users.getSummaries(ownerIds, tx)).map(({ id, name }) => [id, name])),
        submitted: await this.sessions.countSubmitted(ids, tx),
        eligible: await this.invitations.countEligible(ids, tx),
      }

      return {
        items: rows.map((row) => toTeacherExamListItem(row, counts)),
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

async function readPageByNewest(tx: Prisma.TransactionClient, where: Prisma.ExamWhereInput, query: TeacherExamListQueryDto) {
  const rows = await tx.exam.findMany({
    where,
    skip: (query.page - 1) * query.pageSize,
    take: query.pageSize,
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    select: teacherExamListSelect,
  })
  return { rows, total: await tx.exam.count({ where }) }
}

/** The database sorts text byte by byte, so titles are ordered here. A teacher's own exams are few. */
async function readPageByTitle(tx: Prisma.TransactionClient, where: Prisma.ExamWhereInput, query: TeacherExamListQueryDto) {
  const all = await tx.exam.findMany({ where, select: { id: true, title: true } })
  all.sort((left, right) => titleOrder.compare(left.title, right.title) || left.id.localeCompare(right.id))

  const start = (query.page - 1) * query.pageSize
  const pageIds = all.slice(start, start + query.pageSize).map(({ id }) => id)
  const rows = await tx.exam.findMany({ where: { id: { in: pageIds } }, select: teacherExamListSelect })
  const byId = new Map(rows.map((row) => [row.id, row]))
  return { rows: pageIds.flatMap((id) => byId.get(id) ?? []), total: all.length }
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

function toTeacherExamListItem(row: TeacherExamListRow, counts: ExamCounts): TeacherExamListResponse['items'][number] {
  const ownerName = counts.ownerNames.get(row.ownerId)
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
    submittedAttemptCount: counts.submitted.get(row.id) ?? 0,
    eligibleInvitationCount: counts.eligible.get(row.id) ?? 0,
  }
}
