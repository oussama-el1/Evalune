import { IntegrityEventType, SecurityLevel } from "@evalune/contracts"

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

export const WARNING_MESSAGES: Partial<Record<IntegrityEventType, string>> =
{
  FULLSCREEN_EXIT: 'You exited fullscreen mode.',
  TAB_HIDDEN: 'You switched away from the exam tab.',
  WINDOW_BLUR: 'The exam window lost focus.',
  COPY_ATTEMPT: 'Copying is not permitted.',
  PASTE_ATTEMPT: 'Pasting is not permitted.',
  CUT_ATTEMPT: 'Cutting is not permitted.',
  CONTEXT_MENU: 'Right-clicking is not permitted.',
  SELECT_ATTEMPT: 'Text selection is not permitted.',
  PRINT_ATTEMPT: 'Printing is not permitted.',
  SHORTCUT_BLOCKED: 'You used a restricted shortcut.',
  SECOND_SCREEN: 'An additional display was detected.',
  WINDOW_TOO_SMALL: 'Your exam window is too small.',
}

export function getIntegrityAction(type: IntegrityEventType, level: SecurityLevel,): IntegrityAction
{
	return INTEGRITY_EVENT_RULES[type][level]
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