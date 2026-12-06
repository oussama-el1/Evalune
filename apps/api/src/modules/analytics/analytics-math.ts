// Owner: Member 3
// US-40: pure statistics rules (decision G13). No database here, so they are easy to test.
import { ANALYTICS_PASS_RATIO, type AnalyticsScoreBand } from '@evalune/contracts'

/** Rounds to 1 decimal, for percentages and minutes. */
export function round1(value: number): number {
  return Math.round(value * 10) / 10
}

/** Rounds to 2 decimals, for points and the discrimination index. */
export function round2(value: number): number {
  return Math.round(value * 100) / 100
}

export function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

/** Final score as a % of the maximum (0 when the maximum is 0). */
export function percentOf(score: number, max: number): number {
  return max > 0 ? (score / max) * 100 : 0
}

/** Passed = final score ≥ 50% of that attempt's maximum (G13). A maximum of 0 never passes. */
export function passed(finalScore: number, maxScore: number): boolean {
  return maxScore > 0 && finalScore >= maxScore * ANALYTICS_PASS_RATIO - 1e-9
}

/** Ten bands of 10%: 0–9%, 10–19%, …, 90–100% (100% falls in the last band). */
export function distribution(percents: readonly number[]): AnalyticsScoreBand[] {
  const counts = Array.from({ length: 10 }, () => 0)
  for (const percent of percents) {
    const band = Math.min(9, Math.max(0, Math.floor(percent / 10)))
    counts[band]!++
  }
  return counts.map((count, band) => ({
    label: band === 9 ? '90–100%' : `${band * 10}–${band * 10 + 9}%`,
    fromPercent: band * 10,
    toPercent: band === 9 ? 100 : band * 10 + 9,
    count,
  }))
}

/** Fewer attempts than this make the discrimination index meaningless. */
export const DISCRIMINATION_MIN_ATTEMPTS = 5
const GROUP_SHARE = 0.27

/**
 * Discrimination index of one question: correct rate of the best 27% of attempts (by exam percentage) minus
 * the correct rate of the worst 27%. `rows` are the attempts that were given the question.
 */
export function discrimination(rows: readonly { examPercent: number; correct: boolean }[]): number | null {
  if (rows.length < DISCRIMINATION_MIN_ATTEMPTS) return null
  const sorted = [...rows].sort((a, b) => b.examPercent - a.examPercent)
  const size = Math.max(1, Math.round(sorted.length * GROUP_SHARE))
  const rate = (group: typeof sorted) => group.filter((row) => row.correct).length / group.length
  return round2(rate(sorted.slice(0, size)) - rate(sorted.slice(-size)))
}

/** Minutes from start to submit, or null when either time is missing or the order is wrong. */
export function timeSpentMinutes(startedAt: Date | null, submittedAt: Date | null): number | null {
  if (!startedAt || !submittedAt) return null
  const ms = submittedAt.getTime() - startedAt.getTime()
  return ms >= 0 ? ms / 60_000 : null
}

/** Rounds a value that may be null. */
export function maybe(value: number | null, round: (value: number) => number = round1): number | null {
  return value === null ? null : round(value)
}
