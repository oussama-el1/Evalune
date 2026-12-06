const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })
const shortFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })

/** "Thu 1 Oct at 17:00" */
export function formatMoment(iso: string): string {
  const date = new Date(iso)
  return `${dayFormat.format(date)} at ${timeFormat.format(date)}`
}

/** "1 Oct 17:00", for table cells */
export function formatShortMoment(iso: string): string {
  const date = new Date(iso)
  return `${shortFormat.format(date)} ${timeFormat.format(date)}`
}

/** "Thu 1 Oct, 09:00–17:00", or both days when the window spans two */
export function formatWindow(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt)
  const end = new Date(endsAt)
  const startDay = dayFormat.format(start)
  const endDay = dayFormat.format(end)
  if (startDay === endDay) return `${startDay}, ${timeFormat.format(start)}–${timeFormat.format(end)}`
  return `${startDay}, ${timeFormat.format(start)} – ${endDay}, ${timeFormat.format(end)}`
}

/** Scheduled on-site ending for display. A started Attempt uses its persisted deadline. */
export function nominalExamEnding(startsAt: string | null, durationMinutes: number | null): string | null {
  if (startsAt === null || durationMinutes === null) return null
  const end = new Date(Date.parse(startsAt) + durationMinutes * 60_000)
  return Number.isFinite(end.getTime()) ? end.toISOString() : null
}
