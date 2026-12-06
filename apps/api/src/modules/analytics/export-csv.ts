// Owner: Member 3
// US-40: the CSV grade sheet (decision G13). One row per counted student. Pure: no database.
import type { ExportData } from './analytics.service'

/** UTF-8 byte order mark: Excel then reads accents (é, ç, Arabic) correctly. */
export const CSV_BOM = '﻿'
const SEPARATOR = ','
const LINE_END = '\r\n'

/**
 * One cell, safe for spreadsheets:
 * - **formula injection** (OWASP "CSV Injection"): a cell starting with `=`, `+`, `-`, `@`, tab or carriage
 *   return would run as a formula in Excel or LibreOffice, so it gets a leading `'` and is shown as text;
 * - RFC 4180: a cell with a comma, a quote or a line break is wrapped in quotes, quotes doubled.
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  let text = typeof value === 'number' ? formatNumber(value) : value
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function csvLine(cells: readonly (string | number | null | undefined)[]): string {
  return cells.map(csvCell).join(SEPARATOR)
}

/**
 * Columns: student, email, status, submitted at (UTC), time spent, one column per question ("Q1 (2 pts)", empty
 * when that student was not given the question), total, max, penalty, final, %, passed, alerts.
 */
export function renderGradeSheetCsv(data: ExportData): Buffer {
  const questions = data.analytics.questions
  const header = [
    'Student',
    'Email',
    'Status',
    'Submitted at (UTC)',
    'Time spent (min)',
    ...questions.map((question) => `Q${question.number} (${formatNumber(question.points)} pts)`),
    'Total',
    'Max',
    'Penalty',
    'Final score',
    'Percent',
    'Passed',
    'Alerts',
  ]
  const rows = data.students.map(({ attempt, name, email, passed }) => [
    name,
    email,
    attempt.cancelled ? 'Cancelled' : attempt.flagged ? 'Flagged' : 'Submitted',
    attempt.submittedAt ? attempt.submittedAt.toISOString().slice(0, 16).replace('T', ' ') : '',
    attempt.timeSpentMinutes === null ? null : Math.round(attempt.timeSpentMinutes),
    ...questions.map((question) =>
      attempt.questionIds.includes(question.questionId) ? attempt.scores.get(question.questionId) ?? 0 : null),
    attempt.totalScore,
    attempt.maxScore,
    attempt.penaltyPoints,
    attempt.finalScore,
    Math.round(attempt.percent * 10) / 10,
    passed ? 'Yes' : 'No',
    attempt.alerts,
  ])
  const text = CSV_BOM + [header, ...rows].map(csvLine).join(LINE_END) + LINE_END
  return Buffer.from(text, 'utf8')
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100)
}
