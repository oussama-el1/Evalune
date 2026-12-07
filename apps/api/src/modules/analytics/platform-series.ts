// Owner: Member 3
// Platform-wide time series (GET /admin/statistics, and the admin dashboard's growth chart). Counts only, no names.
// TODO(Member 1 / Member 2, C7): users, organizations, exams and attempts have no "count per period" method yet,
// so these read their tables directly, read-only. Swap for their methods when they exist.
import type { PlatformSeriesBucket, PlatformSeriesPoint } from '@evalune/contracts'
import type { PrismaService } from '../../prisma/prisma.service'

const DAY_MS = 24 * 60 * 60 * 1000

/** A UTC window cut into buckets: `since` is the start of the first bucket, `until` the end of the range (exclusive). */
export interface SeriesWindow {
  since: Date
  until: Date
  bucket: PlatformSeriesBucket
}

/** Start of the bucket that contains `date` (UTC; weeks start on Monday, like Postgres `date_trunc('week')`). */
export function bucketStart(date: Date, bucket: PlatformSeriesBucket): Date {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  if (bucket === 'day') return day
  if (bucket === 'week') return new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * DAY_MS)
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
}

export function nextBucket(start: Date, bucket: PlatformSeriesBucket): Date {
  if (bucket === 'day') return new Date(start.getTime() + DAY_MS)
  if (bucket === 'week') return new Date(start.getTime() + 7 * DAY_MS)
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1))
}

/** Every bucket start of the window, oldest first. */
export function bucketStarts(window: SeriesWindow): Date[] {
  const starts: Date[] = []
  for (let cursor = bucketStart(window.since, window.bucket); cursor < window.until; cursor = nextBucket(cursor, window.bucket)) {
    starts.push(cursor)
  }
  return starts
}

/** Day up to 31 days, week up to 26 weeks, month beyond: at most about 30 points on a chart. */
export function chooseBucket(from: Date, toExclusive: Date): PlatformSeriesBucket {
  const days = Math.round((toExclusive.getTime() - from.getTime()) / DAY_MS)
  if (days <= 31) return 'day'
  if (days <= 182) return 'week'
  return 'month'
}

export const isoDay = (date: Date): string => date.toISOString().slice(0, 10)

/** How many of `dates` fall in each bucket of the window, keyed by the bucket's `YYYY-MM-DD`. */
export function countPerBucket(dates: readonly Date[], bucket: PlatformSeriesBucket): Map<string, number> {
  const counts = new Map<string, number>()
  for (const date of dates) {
    const day = isoDay(bucketStart(date, bucket))
    counts.set(day, (counts.get(day) ?? 0) + 1)
  }
  return counts
}

const inWindow = (window: SeriesWindow) => ({ gte: window.since, lt: window.until })

/**
 * New and total accounts per bucket, by role. `totalAccounts` counts every role, deleted accounts left out
 * (like the dashboard's "Total users").
 */
export async function accountGrowth(prisma: PrismaService, window: SeriesWindow) {
  const [rows, before] = await Promise.all([
    prisma.user.findMany({ where: { deletedAt: null, createdAt: inWindow(window) }, select: { createdAt: true, role: true } }),
    prisma.user.count({ where: { deletedAt: null, createdAt: { lt: window.since } } }),
  ])
  const students = countPerBucket(rows.filter((row) => row.role === 'student').map((row) => row.createdAt), window.bucket)
  const teachers = countPerBucket(rows.filter((row) => row.role === 'teacher').map((row) => row.createdAt), window.bucket)
  const all = countPerBucket(rows.map((row) => row.createdAt), window.bucket)
  let total = before
  return bucketStarts(window).map((start) => {
    const day = isoDay(start)
    total += all.get(day) ?? 0
    return { period: day, newStudents: students.get(day) ?? 0, newTeachers: teachers.get(day) ?? 0, totalAccounts: total }
  })
}

/** Every number of the statistics page, one point per bucket. */
export async function platformSeries(prisma: PrismaService, window: SeriesWindow): Promise<PlatformSeriesPoint[]> {
  const [accounts, organizationRows, organizationsBefore, examRows, attemptRows] = await Promise.all([
    accountGrowth(prisma, window),
    prisma.organization.findMany({ where: { deletedAt: null, createdAt: inWindow(window) }, select: { createdAt: true } }),
    prisma.organization.count({ where: { deletedAt: null, createdAt: { lt: window.since } } }),
    prisma.exam.findMany({ where: { createdAt: inWindow(window) }, select: { createdAt: true } }),
    prisma.attempt.findMany({ where: { startedAt: inWindow(window) }, select: { startedAt: true, submittedAt: true } }),
  ])
  const organizations = countPerBucket(organizationRows.map((row) => row.createdAt), window.bucket)
  const exams = countPerBucket(examRows.map((row) => row.createdAt), window.bucket)
  const startedAt = attemptRows.flatMap((row) => (row.startedAt ? [row.startedAt] : []))
  const started = countPerBucket(startedAt, window.bucket)
  const submitted = countPerBucket(attemptRows.flatMap((row) => (row.startedAt && row.submittedAt ? [row.startedAt] : [])), window.bucket)
  let totalOrganizations = organizationsBefore
  return accounts.map((point) => {
    const newOrganizations = organizations.get(point.period) ?? 0
    totalOrganizations += newOrganizations
    const attemptsStarted = started.get(point.period) ?? 0
    const attemptsSubmitted = submitted.get(point.period) ?? 0
    return {
      ...point,
      newOrganizations,
      totalOrganizations,
      examsCreated: exams.get(point.period) ?? 0,
      attemptsStarted,
      attemptsSubmitted,
      completionRate: attemptsStarted > 0 ? Math.round((attemptsSubmitted / attemptsStarted) * 1000) / 10 : null,
    }
  })
}
