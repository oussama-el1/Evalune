import type { ResultsVisibility } from '@evalune/contracts'
import type { IntegrityPolicyValues } from './api'

// Browser time, as in the exam header, with the zone named: "3 Dec 2026, 23:00 GMT+1".
export const overviewDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
})

const pointsNumber = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 })

export function formatPoints(points: number): string {
  return pointsNumber.format(points)
}

export function formatMinutes(minutes: number | null): string {
  return minutes === null ? 'Not set' : `${minutes} min`
}

// The server uses 15 minutes when an on-site exam leaves late joining empty.
export function formatLateJoin(minutes: number | null): string {
  return minutes === null ? '15 min (default)' : `${minutes} min`
}

export function formatResults(visibility: ResultsVisibility): string {
  return visibility === 'score_only' ? 'Score only' : 'Per-question correction'
}

const securityLabels = { standard: 'Standard', strict: 'Strict', maximum: 'Maximum' }

/** "Strict · lock after 3", as in the design. */
export function formatSecurity(policy: IntegrityPolicyValues): string {
  const level = securityLabels[policy.securityLevel]
  const threshold = policy.violationThreshold
  if (policy.violationRule === 'lock_after') return `${level} · lock after ${threshold}`
  if (policy.violationRule === 'auto_submit_after') return `${level} · auto-submit after ${threshold}`
  return `${level} · warn only`
}
