// Sample data for the parts of the dashboard whose features are planned but not built yet (decision E18).
// Replace each one with its real source when it exists; the page labels them "Sample data" until then.

/** Short answers waiting for review: grading with AI suggestions (US-35, Member 3). */
export const SAMPLE_AWAITING_REVIEW = { count: 59, note: '2 low confidence' }

/** Live anti-cheating alerts: integrity events (US-31, Member 4). */
export interface SampleAlert {
  student: string
  event: 'FULLSCREEN_EXIT' | 'TAB_HIDDEN' | 'DISCONNECTED' | 'COPY_ATTEMPT' | 'MULTIPLE_SCREENS'
  detail: string
  severity: 'error' | 'warning'
}

const SAMPLE_ALERTS: SampleAlert[] = [
  { student: 'Tomás Rivera', event: 'FULLSCREEN_EXIT', detail: 'Attempt locked · 3 of 3 warnings', severity: 'error' },
  { student: 'Ingrid Halvorsen', event: 'TAB_HIDDEN', detail: '6 s on question 12', severity: 'warning' },
  { student: 'Kwame Mensah', event: 'DISCONNECTED', detail: 'No heartbeat for 48 s', severity: 'warning' },
  { student: 'Lena Fischer', event: 'COPY_ATTEMPT', detail: 'Question 4 · 2 of 3 warnings', severity: 'warning' },
  { student: 'Arjun Patel', event: 'MULTIPLE_SCREENS', detail: 'Second display detected', severity: 'error' },
  { student: 'Sofia Rossi', event: 'TAB_HIDDEN', detail: '14 s on question 7', severity: 'warning' },
  { student: 'Mateo García', event: 'FULLSCREEN_EXIT', detail: '1 of 3 warnings', severity: 'warning' },
  { student: 'Hana Sato', event: 'DISCONNECTED', detail: 'No heartbeat for 2 min', severity: 'error' },
  { student: 'Oliver Brown', event: 'COPY_ATTEMPT', detail: 'Question 9 · 1 of 3 warnings', severity: 'warning' },
]

const ALERTS_PER_OPEN_EXAM = 3

/** Alerts only happen while an exam is open: a few per open exam, none otherwise. */
export function sampleAlertsFor(openExamCount: number): SampleAlert[] {
  return SAMPLE_ALERTS.slice(0, openExamCount * ALERTS_PER_OPEN_EXAM)
}

export function alertNote(alerts: SampleAlert[]): string | undefined {
  const serious = alerts.filter((alert) => alert.severity === 'error').length
  if (serious === 0) return undefined
  return serious === 1 ? '1 needs attention' : `${serious} need attention`
}
