import { IntegrityEventInput, IntegrityEventType, IntegritySeverity, SecurityLevel } from "@evalune/contracts"
import { AppError } from "../../../common/errors/app-error"
import { HttpStatus } from "@nestjs/common/enums/http-status.enum"
import type { Prisma } from "../../../generated/prisma/client"

export const ALERT_WITHOUT_VIOLATION_TYPES = [IntegrityEventType.SECOND_SESSION, IntegrityEventType.OUT_OF_AREA] as const

export const ALERT_EVENT_FILTER: Prisma.IntegrityEventWhereInput = {
  OR: [
    { countsAsViolation: true },
    { type: { in: [...ALERT_WITHOUT_VIOLATION_TYPES] } },
  ],
}











// S18: per attempt, at most 200 log-only browser events are saved (the rest are accepted, not saved),
// and at most 200 counted violations (the next batch with a violation gets 429).
export const MAX_LOGGED_EVENTS_PER_ATTEMPT = 200
export const MAX_COUNTED_EVENTS_PER_ATTEMPT = 200
export const MAX_DETAILS_BYTES = 2048

export const CLIENT_EVENT_TYPES = new Set<IntegrityEventType>([
  'FULLSCREEN_EXIT',
  'TAB_HIDDEN',
  'WINDOW_BLUR',
  'COPY_ATTEMPT',
  'PASTE_ATTEMPT',
  'CUT_ATTEMPT',
  'CONTEXT_MENU',
  'SELECT_ATTEMPT',
  'PRINT_ATTEMPT',
  'SHORTCUT_BLOCKED',
  'SECOND_SCREEN',
  'WINDOW_TOO_SMALL',
])

export const WARNING_MESSAGES: Partial<Record<IntegrityEventType, string>> = {
  FULLSCREEN_EXIT: 'You exited fullscreen mode. Return to fullscreen to continue the exam.',

  TAB_HIDDEN: 'You switched away from the exam tab. Stay on the exam tab.',

  COPY_ATTEMPT: 'Copying is not permitted. Complete your answers without copying content.',

  PASTE_ATTEMPT: 'Pasting is not permitted. Type your answers directly.',

  CUT_ATTEMPT: 'Cutting is not permitted. Edit your answers directly.',

  CONTEXT_MENU: 'Right-clicking is not permitted. Avoid opening the context menu.',

  SELECT_ATTEMPT: 'Text selection is restricted. Avoid selecting protected exam content.',

  PRINT_ATTEMPT: 'Printing is not permitted. Continue the exam without printing.',

  SHORTCUT_BLOCKED: 'You used a restricted shortcut. Avoid using restricted keyboard shortcuts.',

  SECOND_SCREEN: 'An additional display was detected. Disconnect the additional display.',

  WINDOW_TOO_SMALL: 'Your exam window is too small. Enlarge your browser window.',

  WINDOW_BLUR: 'The exam window lost focus for more than 7 seconds. Keep the exam window focused.',
}

export function getIntegrityAction(type: IntegrityEventType, level: SecurityLevel,): IntegrityAction
{
	return INTEGRITY_EVENT_RULES[type][level]
}

export function validateEvents(event: IntegrityEventInput): void
{
  if (!CLIENT_EVENT_TYPES.has(event.type))
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', `Invalid event type: ${event.type}`)

  if (event.details !== undefined && Buffer.byteLength(JSON.stringify(event.details)) > MAX_DETAILS_BYTES)
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Event details must be at most 2 KB.')

  if (event.type === 'WINDOW_BLUR')
  {
      if ( typeof event.durationMs !== 'number' || !Number.isInteger(event.durationMs) || event.durationMs < 0)
        throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'WINDOW_BLUR requires a valid durationMs.')
      if (typeof event.details?.tabStayedVisible !== 'boolean')
          throw new AppError( HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'WINDOW_BLUR requires tabStayedVisible.')
  }
}


const WINDOW_BLUR_LIMIT_MS = 7_000

export function countsAsViolation(event: IntegrityEventInput, level: SecurityLevel,): boolean // return true it count as violation for the integrity policy, false otherwise
{

  if (event.type === 'WINDOW_BLUR')
  {
    return ( level !== 'standard' && (event.durationMs ?? 0) > WINDOW_BLUR_LIMIT_MS && event.details?.tabStayedVisible === true )
  }

  return getIntegrityAction(event.type, level) === 'count'
}

export type IntegrityAction = | 'log' | 'count' | 'refuse' | 'lock' | 'review'

  export const INTEGRITY_EVENT_RULES: Record< IntegrityEventType, Record<SecurityLevel, IntegrityAction> > =
  {
  FULLSCREEN_EXIT: {
    standard: 'log',
    strict: 'count',
    maximum: 'count',
  },
  TAB_HIDDEN: {
    standard: 'count',
    strict: 'count',
    maximum: 'count',
  },
  WINDOW_BLUR: {
    standard: 'log',
    strict: 'log',
    maximum: 'log',
  },
  COPY_ATTEMPT: {
    standard: 'log',
    strict: 'count',
    maximum: 'count',
  },
  PASTE_ATTEMPT: {
    standard: 'log',
    strict: 'count',
    maximum: 'count',
  },
  CUT_ATTEMPT: {
    standard: 'log',
    strict: 'count',
    maximum: 'count',
  },
  CONTEXT_MENU: {
    standard: 'log',
    strict: 'log',
    maximum: 'log',
  },
  SELECT_ATTEMPT: {
    standard: 'log',
    strict: 'log',
    maximum: 'log',
  },
  PRINT_ATTEMPT: {
    standard: 'count',
    strict: 'count',
    maximum: 'count',
  },
  SHORTCUT_BLOCKED: {
    standard: 'log',
    strict: 'log',
    maximum: 'log',
  },
  SECOND_SCREEN: {
    standard: 'log',
    strict: 'count',
    maximum: 'count',
  },
  WINDOW_TOO_SMALL: {
    standard: 'log',
    strict: 'log',
    maximum: 'log',
  },
  SECOND_SESSION: {
    standard: 'refuse',
    strict: 'refuse',
    maximum: 'refuse',
  },
  DISCONNECTED: {
    standard: 'log',
    strict: 'log',
    maximum: 'log',
  },
  RECONNECTED: {
    standard: 'log',
    strict: 'log',
    maximum: 'log',
  },
  OUT_OF_AREA: {
    standard: 'lock',
    strict: 'lock',
    maximum: 'lock',
  },
  SIMILAR_ANSWERS: {
    standard: 'review',
    strict: 'review',
    maximum: 'review',
  },
}

export const EVENT_SEVERITY: Record<IntegrityEventType, IntegritySeverity> = {
  FULLSCREEN_EXIT: 'medium',
  TAB_HIDDEN: 'medium',
  WINDOW_BLUR: 'low',
  COPY_ATTEMPT: 'medium',
  PASTE_ATTEMPT: 'medium',
  CUT_ATTEMPT: 'medium',
  CONTEXT_MENU: 'low',
  SELECT_ATTEMPT: 'low',
  PRINT_ATTEMPT: 'medium',
  SHORTCUT_BLOCKED: 'low',
  SECOND_SCREEN: 'high',
  WINDOW_TOO_SMALL: 'low',
  SECOND_SESSION: 'high',
  DISCONNECTED: 'info',
  RECONNECTED: 'info',
  OUT_OF_AREA: 'high',
  SIMILAR_ANSWERS: 'high',
}

export function getEventSeverity(
  type: IntegrityEventType,
  counted: boolean,
): IntegritySeverity {
  if (type === 'WINDOW_BLUR' && counted)
  {
    return 'medium'
  }

  return EVENT_SEVERITY[type]
}
export type SessionIntegrityEventType =
  | 'SECOND_SESSION'
  | 'DISCONNECTED'
  | 'RECONNECTED'

  export const TEACHER_NOTIFICATION_MESSAGES: Partial<Record<IntegrityEventType, string>> = {
    OUT_OF_AREA:
      'A student was detected outside the permitted exam area.',

    SECOND_SESSION:
      'An additional exam session was detected.',

    SIMILAR_ANSWERS:
      'Similar answers were detected and require your review.'
  }
