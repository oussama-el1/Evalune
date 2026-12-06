import type { StudentExamEntry } from '@evalune/contracts'

export function lobbyOpensAt(startsAt: Date): Date {
  return new Date(startsAt.getTime() - 15 * 60_000)
}

/** Both exam types use the persisted start window. On-site late join is already included. */
export function examEntryAvailability(exam: {
  status: string
  windowStartsAt: Date | null
  windowEndsAt: Date | null
}, now: Date): StudentExamEntry {
  const { status, windowStartsAt, windowEndsAt } = exam
  if (status === 'closed' || status === 'in_review' || status === 'results_published') return 'closed'
  if ((status !== 'published' && status !== 'open') || !windowStartsAt || !windowEndsAt) return 'unavailable'
  if (now >= windowEndsAt) return 'closed'
  if (now < lobbyOpensAt(windowStartsAt)) return 'before_lobby'
  return now < windowStartsAt ? 'lobby' : 'start'
}
