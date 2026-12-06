// Owner: Member 3
// US-40: the class summary PDF (decision G13): headline numbers, score distribution, hardest questions and the
// students' final scores. Same pdfkit style as the student report (grading/result-report.ts). Limit: pdfkit's
// built-in Helvetica covers Latin text only; Arabic names or titles need an embedded TTF font later.
import PDFDocument from 'pdfkit'
import type { ExportData } from './analytics.service'

const MUTED = '#5b6472'
const BAR = '#2f6f5e'
const LINE = '#d9dde3'
const HARDEST_COUNT = 5

export function renderAnalyticsReport(data: ExportData): Promise<Buffer> {
  const { analytics, students } = data
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Statistics: ${analytics.exam.title}`, Producer: 'Evalune' } })
  const chunks: Buffer[] = []
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
  })
  const width = doc.page.width - 100

  doc.font('Helvetica-Bold').fontSize(20).fillColor('black').text(analytics.exam.title)
  const subtitle = [analytics.exam.group, analytics.exam.windowStartsAt && formatDate(analytics.exam.windowStartsAt), `Generated ${formatDate(data.generatedAt.toISOString())}`]
  doc.moveDown(0.3).font('Helvetica').fontSize(10).fillColor(MUTED).text(subtitle.filter(Boolean).join(' · '))
  doc.text(`Attempts counted: ${scopeLabel(analytics.filters.attempts)}. Pass mark: ${Math.round(analytics.passRatio * 100)}% of the maximum.`)
  if (analytics.provisional) {
    doc.moveDown(0.4).fillColor('black').text('Provisional: results are not published yet, so these numbers come from the current grades and may still change.')
  }

  const k = analytics.kpis
  section(doc, 'Summary')
  const lines = [
    `Average: ${k.averageScore === null ? '-' : `${num(k.averageScore)} / ${num(k.averageMaxScore ?? 0)}`} (${pct(k.averagePercent)})`,
    `Median: ${pct(k.medianPercent)} · Lowest: ${pct(k.lowestPercent)} · Highest: ${pct(k.highestPercent)}`,
    `Pass rate: ${pct(k.passRate)}${k.passRateDelta === null ? '' : ` (${k.passRateDelta >= 0 ? '+' : ''}${num(k.passRateDelta)} pts vs previous exam)`}`,
    `Students counted: ${k.includedCount} of ${k.submittedCount} submitted (${k.studentCount} invited)`,
    `Average time: ${k.averageTimeMinutes === null ? '-' : `${Math.round(k.averageTimeMinutes)} min`} · Integrity alerts: ${k.alertCount} (${k.attemptsWithAlerts} student${k.attemptsWithAlerts === 1 ? '' : 's'})`,
  ]
  doc.font('Helvetica').fontSize(11).fillColor('black')
  for (const line of lines) doc.text(line)

  section(doc, 'Score distribution')
  const most = Math.max(1, ...analytics.distribution.map((band) => band.count))
  doc.font('Helvetica').fontSize(9)
  for (const band of analytics.distribution) {
    ensureSpace(doc, 16)
    const y = doc.y
    doc.fillColor(MUTED).text(band.label, 50, y, { width: 60 })
    const barWidth = ((width - 110) * band.count) / most
    if (barWidth > 0) doc.rect(115, y + 1, barWidth, 9).fill(BAR)
    doc.fillColor('black').text(String(band.count), 120 + barWidth, y)
    doc.x = 50
    doc.y = y + 14
  }

  section(doc, 'Hardest questions')
  const hardest = analytics.questions
    .filter((question) => question.correctRate !== null)
    .sort((a, b) => a.correctRate! - b.correctRate! || a.number - b.number)
    .slice(0, HARDEST_COUNT)
  doc.font('Helvetica').fontSize(10).fillColor('black')
  if (hardest.length === 0) doc.fillColor(MUTED).text('No question was answered by a counted student.')
  for (const question of hardest) {
    ensureSpace(doc, 30)
    doc.font('Helvetica-Bold').fillColor('black').text(`Q${question.number}. ${truncate(question.text, 140)}`)
    doc.font('Helvetica').fillColor(MUTED).text(
      `Correct: ${pct(question.correctRate)} · Average: ${num(question.averageScore ?? 0)} / ${num(question.points)} · Discrimination: ${question.discrimination === null ? '-' : question.discrimination.toFixed(2)}`,
    )
    doc.moveDown(0.3)
  }

  section(doc, 'Students')
  const columns = [{ label: 'Student', x: 50, w: 250 }, { label: 'Final', x: 305, w: 90 }, { label: '%', x: 400, w: 50 }, { label: 'Result', x: 455, w: 90 }]
  const row = (cells: string[], bold = false) => {
    ensureSpace(doc, 16)
    const y = doc.y
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).fillColor('black')
    cells.forEach((cell, i) => doc.text(cell, columns[i]!.x, y, { width: columns[i]!.w, lineBreak: false, ellipsis: true }))
    doc.moveTo(50, y + 12).lineTo(50 + width, y + 12).strokeColor(LINE).lineWidth(0.5).stroke()
    doc.x = 50
    doc.y = y + 15
  }
  row(columns.map((column) => column.label), true)
  if (students.length === 0) doc.font('Helvetica').fontSize(10).fillColor(MUTED).text('No student counted with these filters.')
  for (const student of students) {
    const { attempt } = student
    row([
      student.name,
      `${num(attempt.finalScore)} / ${num(attempt.maxScore)}`,
      pct(Math.round(attempt.percent * 10) / 10),
      attempt.cancelled ? 'Cancelled' : student.passed ? 'Passed' : 'Not passed',
    ])
  }

  doc.end()
  return done
}

function section(doc: PDFKit.PDFDocument, title: string): void {
  ensureSpace(doc, 60)
  doc.x = 50
  doc.moveDown(1.2).font('Helvetica-Bold').fontSize(13).fillColor('black').text(title)
  doc.moveDown(0.4)
}

function ensureSpace(doc: PDFKit.PDFDocument, height: number): void {
  if (doc.y + height > doc.page.height - doc.page.margins.bottom) {
    doc.addPage()
    doc.x = 50
  }
}

function scopeLabel(scope: string): string {
  if (scope === 'exclude_flagged') return 'submitted, without flagged or cancelled attempts'
  if (scope === 'include_cancelled') return 'every submitted attempt, cancelled ones included'
  return 'every submitted attempt except cancelled ones'
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

function num(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, '')
}

function pct(value: number | null): string {
  return value === null ? '-' : `${num(value)}%`
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}
