import type { ExamType, PatchDraftExamRequest, PatchDraftExamResponse } from '@evalune/contracts'

export const MAX_MINUTES = 2_147_483_647
export const DEFAULT_LATE_JOIN_MINUTES = 15
const DAY_MS = 86_400_000

type TimeField = 'windowStartsAt' | 'windowEndsAt'
type MinutesField = 'durationMinutes' | 'lateJoinMinutes'
type ScheduleField = TimeField | MinutesField
export type SchedulePatch = Pick<PatchDraftExamRequest, ScheduleField>
export type ScheduleErrors = Partial<Record<ScheduleField, string[]>>
export type LocalTime = { value: string; preferred: string | null; zone?: string; badInput?: boolean; utc?: boolean }
export type MinuteInput = { value: string; badInput?: boolean }
export type ScheduleDraft = Record<TimeField, LocalTime> & Record<MinutesField, MinuteInput>
const sharedFields = ['windowStartsAt', 'durationMinutes'] as const

function pad(value: number, width = 2) {
  return String(value).padStart(width, '0')
}

const wallFormatters = new Map<string, Intl.DateTimeFormat>()

function wallFields(date: Date, zone: string) {
  let formatter = wallFormatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, calendar: 'gregory', numberingSystem: 'latn', era: 'short',
      year: 'numeric', month: '2-digit', day: '2-digit', hourCycle: 'h23',
      hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3,
    })
    wallFormatters.set(zone, formatter)
  }
  const { era, year, month, day, hour, minute, second, fractionalSecond } = Object.fromEntries(
    formatter.formatToParts(date).map(({ type, value }) => [type, value]),
  )
  return { year: era === 'BC' ? 1 - Number(year) : Number(year), month, day, hour, minute, second, fractionalSecond }
}

function wallTime({ year, month, day, hour, minute, second, fractionalSecond }: ReturnType<typeof wallFields>) {
  return `${pad(year, 4)}-${month}-${day}T${hour}:${minute}:${second}.${fractionalSecond}`
}

export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export function localTimeFromInstant(instant: string | null, zone = browserTimeZone()): LocalTime {
  if (!instant) return { value: '', preferred: null, zone }
  const fields = wallFields(new Date(instant), zone)
  // At the contract's boundaries the local calendar can fall outside the date input's range.
  const utc = fields.year < 1 || fields.year > 9999
  const [whole, fraction] = (utc ? instant.slice(0, -1) : wallTime(fields)).split('.')
  const value = fraction === '000' ? whole.replace(/:00$/, '') : `${whole}.${fraction.replace(/0+$/, '')}`
  return { value, preferred: instant, utc, zone }
}

function supportedInstant(date: Date) {
  return date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999
}

export function resolveLocalTime(input: LocalTime): { instant?: string | null; candidates: string[]; error?: string } {
  const candidates: string[] = []
  if (input.badInput) return { candidates, error: 'Enter a complete date and time.' }
  if (!input.value) return { instant: null, candidates }
  const parts = /^(\d{4}-\d\d-\d\dT\d\d:\d\d)(?::(\d\d)(?:\.(\d{1,3}))?)?$/.exec(input.value)
  if (!parts) return { candidates, error: 'Enter a valid date and time.' }
  const wall = `${parts[1]}:${parts[2] ?? '00'}.${(parts[3] ?? '').padEnd(3, '0')}`
  const utc = new Date(`${wall}Z`)
  if (!supportedInstant(utc) || utc.toISOString() !== `${wall}Z`) {
    return { candidates, error: 'Enter a valid date and time.' }
  }
  if (input.utc) return { candidates, instant: utc.toISOString() }

  // Sample the zone offsets on both sides of a transition and round-trip each candidate.
  // Using local calendar fields also retains historical offsets that include seconds.
  const zone = input.zone ?? browserTimeZone()
  const epochs = new Set<number>()
  for (const days of [-2, -1, 0, 1, 2]) {
    const epoch = utc.getTime() + days * DAY_MS
    const local = wallFields(new Date(epoch), zone)
    const asUtc = new Date(0)
    asUtc.setUTCFullYear(local.year, Number(local.month) - 1, Number(local.day))
    asUtc.setUTCHours(Number(local.hour), Number(local.minute), Number(local.second), Number(local.fractionalSecond))
    epochs.add(utc.getTime() - (asUtc.getTime() - epoch))
  }
  if (input.preferred) epochs.add(Date.parse(input.preferred))
  for (const epoch of [...epochs].sort((earlier, later) => earlier - later)) {
    const date = new Date(epoch)
    if (supportedInstant(date) && wallTime(wallFields(date, zone)) === wall) candidates.push(date.toISOString())
  }
  if (!candidates.length) return { candidates, error: 'This local time is unavailable in your browser’s time zone. Choose another time.' }
  if (candidates.length === 1) return { instant: candidates[0], candidates }
  if (input.preferred && candidates.includes(input.preferred)) return { instant: input.preferred, candidates }
  return { candidates, error: 'This local time occurs twice. Choose an occurrence.' }
}

export function scheduleFromExam(exam: Readonly<PatchDraftExamResponse>, zone = browserTimeZone()): ScheduleDraft {
  return {
    windowStartsAt: localTimeFromInstant(exam.windowStartsAt, zone),
    windowEndsAt: localTimeFromInstant(exam.type === 'remote' ? exam.windowEndsAt : null, zone),
    durationMinutes: { value: exam.durationMinutes?.toString() ?? '' },
    lateJoinMinutes: { value: exam.type === 'on_site' ? exam.lateJoinMinutes?.toString() ?? '' : '' },
  }
}

export function scheduleFields(type: ExamType): readonly ScheduleField[] {
  return type === 'remote' ? [...sharedFields, 'windowEndsAt'] : [...sharedFields, 'lateJoinMinutes']
}

function equivalent(field: ScheduleField, first: ScheduleDraft, second: ScheduleDraft) {
  if (field === 'windowStartsAt' || field === 'windowEndsAt') {
    const a = resolveLocalTime(first[field])
    const b = resolveLocalTime(second[field])
    if (!a.error && !b.error) return a.instant === b.instant
    return first[field].value === second[field].value && first[field].preferred === second[field].preferred &&
      Boolean(first[field].badInput) === Boolean(second[field].badInput)
  }
  const a = first[field].badInput ? undefined : minutesValue(first[field].value)
  const b = second[field].badInput ? undefined : minutesValue(second[field].value)
  if (a !== undefined && b !== undefined) return a === b
  return first[field].value === second[field].value && Boolean(first[field].badInput) === Boolean(second[field].badInput)
}

export function rebaseSchedule(exam: Readonly<PatchDraftExamResponse>, reference: ScheduleDraft, current: ScheduleDraft, priorType: ExamType, base = scheduleFromExam(exam, reference.windowStartsAt.zone)): ScheduleDraft {
  const fields = priorType === exam.type ? scheduleFields(exam.type) : sharedFields
  return {
    ...base,
    ...Object.fromEntries(fields.filter((field) => !equivalent(field, current, reference)).map((field) => [field, current[field]])),
  }
}

export function discardedScheduleField(
  priorType: ExamType, nextType: ExamType, reference: ScheduleDraft, current: ScheduleDraft,
): 'windowEndsAt' | 'lateJoinMinutes' | null {
  if (priorType === nextType) return null
  const field = priorType === 'remote' ? 'windowEndsAt' : 'lateJoinMinutes'
  return equivalent(field, reference, current) ? null : field
}

export function currentScheduleErrors(errors: Record<string, string[]>, submitted: ScheduleDraft, current: ScheduleDraft, type: ExamType): ScheduleErrors {
  return Object.fromEntries(scheduleFields(type).flatMap((field) => {
    if (!errors[field]?.length || !equivalent(field, current, submitted)) return []
    // The backend attaches this specific relationship error to the end field.
    const messages = field === 'windowEndsAt' && !equivalent('windowStartsAt', current, submitted)
      ? errors[field].filter((message) => message !== 'End must follow start.')
      : errors[field]
    return messages.length ? [[field, messages]] : []
  }))
}

function minutesValue(value: string): number | null | undefined {
  if (!value.trim()) return null
  const minutes = Number(value)
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES ? minutes : undefined
}

export function prepareSchedule(exam: Readonly<PatchDraftExamResponse>, draft: ScheduleDraft) {
  const patch: SchedulePatch = {}
  const errors: ScheduleErrors = {}
  const starts = resolveLocalTime(draft.windowStartsAt)
  const ends = exam.type === 'remote' ? resolveLocalTime(draft.windowEndsAt) : undefined
  for (const [field, time] of [['windowStartsAt', starts], ['windowEndsAt', ends]] as const) {
    if (!time) continue
    if (time.error) errors[field] = [time.error]
    else if (time.instant !== undefined && time.instant !== exam[field]) patch[field] = time.instant
  }
  const minuteFields: MinutesField[] = exam.type === 'remote' ? ['durationMinutes'] : ['durationMinutes', 'lateJoinMinutes']
  for (const field of minuteFields) {
    const value = draft[field].badInput ? undefined : minutesValue(draft[field].value)
    if (value === undefined) errors[field] = [minutesError(field)]
    else if (value !== exam[field]) patch[field] = value
  }
  if (starts.instant && ends?.instant && Date.parse(ends.instant) <= Date.parse(starts.instant)) {
    errors.windowEndsAt = ['The window must close after it opens.']
  }
  if (exam.type === 'on_site' && !errors.lateJoinMinutes) {
    const allowance = minutesValue(draft.lateJoinMinutes.value) ?? DEFAULT_LATE_JOIN_MINUTES
    const duration = minutesValue(draft.durationMinutes.value)
    if (!errors.durationMinutes && duration != null && allowance > duration) {
      errors.lateJoinMinutes = ['Late joining cannot exceed the exam duration.']
    } else if (starts.instant && !supportedInstant(new Date(Date.parse(starts.instant) + allowance * 60_000))) {
      errors.lateJoinMinutes = ['The start and late-join allowance place the window end outside the supported date range.']
    }
  }
  return { patch, errors, times: { windowStartsAt: starts, windowEndsAt: ends } }
}

export function browserOffset(instant: string, timeZone = browserTimeZone()): string {
  return new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(new Date(instant)).find(({ type }) => type === 'timeZoneName')?.value ?? ''
}

// Late join may stay blank (the server default applies); the duration is needed to publish.
function minutesError(field: MinutesField): string {
  if (field === 'lateJoinMinutes') return 'Enter a whole number from 1 to 2,147,483,647, or leave it blank.'
  return 'Enter a whole number from 1 to 2,147,483,647.'
}
