// Owner: Member 2
// Read-only exam data for Grading and Analytics reports (results, statistics, student results).
import type { ExamStatus } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'

export const EXAM_REPORT_SELECT = {
  id: true,
  organizationId: true,
  ownerId: true,
  title: true,
  group: true,
  status: true,
  archivedAt: true,
  type: true,
  code: true,
  windowStartsAt: true,
  windowEndsAt: true,
  resultsVisibility: true,
  resultsPublishedAt: true,
} satisfies Prisma.ExamSelect

export type ExamReportInfo = Prisma.ExamGetPayload<{ select: typeof EXAM_REPORT_SELECT }>

export interface ExamReportFilter {
  ownerId: string
  statuses: readonly ExamStatus[]
  organizationIds?: readonly string[]
  excludeArchived?: boolean
  /** Case-insensitive match; `null` keeps only exams without a group. */
  group?: string | null
  /** Inclusive bounds on the exam's window start. */
  windowFrom?: Date
  windowTo?: Date
  order: 'newest' | 'oldest'
}

/** A half-open time range: `from` included, `until` excluded. */
export interface TimeRange {
  from: Date
  until: Date
}

export function examReportWhere(filter: ExamReportFilter): Prisma.ExamWhereInput {
  const window = filter.windowFrom || filter.windowTo
    ? { ...(filter.windowFrom && { gte: filter.windowFrom }), ...(filter.windowTo && { lte: filter.windowTo }) }
    : undefined
  return {
    ownerId: filter.ownerId,
    status: { in: [...filter.statuses] },
    ...(filter.organizationIds && { organizationId: { in: [...filter.organizationIds] } }),
    ...(filter.excludeArchived && { archivedAt: null }),
    ...(filter.group === null && { group: null }),
    ...(filter.group && { group: { equals: filter.group, mode: 'insensitive' as const } }),
    ...(window && { windowStartsAt: window }),
  }
}

export function examReportOrder(order: ExamReportFilter['order']): Prisma.ExamOrderByWithRelationInput[] {
  const direction = order === 'newest' ? 'desc' : 'asc'
  return [{ windowStartsAt: direction }, { id: 'asc' }]
}
