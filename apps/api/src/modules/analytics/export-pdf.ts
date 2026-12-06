// Owner: Member 3
// US-40: the class summary PDF (decision G13): headline numbers, score distribution, hardest questions and the
// students' final scores. Same layout as the student report (common/pdf/report-layout.ts).
import type { AnalyticsQuestionStat, ExamAnalyticsResponse } from '@evalune/contracts'
import {
  COLORS,
  PAGE,
  contentWidth,
  createReport,
  drawBar,
  drawBrandBar,
  drawFooters,
  drawInfoGrid,
  drawNotice,
  drawPill,
  drawSectionTitle,
  drawTitle,
  ensureSpace,
  examTypeLabel,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatWindow,
  type InfoItem,
} from '../../common/pdf/report-layout'
import type { AnalyticsReportContext, ExportData, ExportStudentRow } from './analytics.service'

type Doc = PDFKit.PDFDocument

const HARDEST_COUNT = 5

const STATUS_LABELS: Record<ExamAnalyticsResponse['exam']['status'], string> = {
  closed: 'Closed',
  in_review: 'In review',
  results_published: 'Results published',
}

interface Column {
  label: string
  width: number
  align?: 'left' | 'right' | 'center'
}

export function renderAnalyticsReport(data: ExportData, context: AnalyticsReportContext): Promise<Buffer> {
  const { analytics } = data
  const { doc, done } = createReport(`Statistics: ${analytics.exam.title}`)

  drawBrandBar(doc, 'Class results report', `Generated ${formatDateTime(data.generatedAt.toISOString())}`)
  drawTitle(doc, analytics.exam.title, context.organizationName)
  drawInfoGrid(doc, infoItems(analytics, context))
  if (analytics.provisional) {
    drawNotice(
      doc,
      'warning',
      'Provisional numbers',
      'Results are not published yet, so these numbers come from the current grades and may still change.',
    )
  }

  drawSectionTitle(doc, 'Summary')
  drawKpiTiles(doc, analytics)
  drawSectionTitle(doc, 'Score distribution', 170)
  drawDistribution(doc, analytics)
  drawSectionTitle(doc, 'Hardest questions')
  drawHardestQuestions(doc, analytics.questions)
  drawSectionTitle(doc, 'Students')
  drawStudents(doc, data.students)

  drawFooters(doc, `Evalune  ·  ${analytics.exam.title}  ·  Confidential: contains students' personal data`)
  doc.end()
  return done
}

function infoItems(analytics: ExamAnalyticsResponse, context: AnalyticsReportContext): InfoItem[] {
  const { exam } = analytics
  const items: InfoItem[] = [
    { label: 'Organization', value: context.organizationName },
    { label: 'Teacher', value: context.teacherName },
    { label: 'Group', value: exam.group ?? 'No group' },
    { label: 'Exam type', value: exam.code ? `${examTypeLabel(exam.type)} (code ${exam.code})` : examTypeLabel(exam.type) },
    { label: 'Exam window', value: formatWindow(exam.windowStartsAt, exam.windowEndsAt) },
    { label: 'Status', value: STATUS_LABELS[exam.status] },
    { label: 'Attempts counted', value: scopeLabel(analytics.filters.attempts) },
    { label: 'Pass mark', value: `${Math.round(analytics.passRatio * 100)}% of the maximum score` },
  ]
  return items
}

/** Six tiles, three per row: average, median, pass rate, students, time, alerts. */
function drawKpiTiles(doc: Doc, analytics: ExamAnalyticsResponse): void {
  const k = analytics.kpis
  const tiles: [string, string, string][] = [
    ['Average', formatPercent(k.averagePercent), k.averageScore === null ? 'No score yet' : `${formatNumber(k.averageScore)} / ${formatNumber(k.averageMaxScore ?? 0)} points`],
    ['Median', formatPercent(k.medianPercent), `Lowest ${formatPercent(k.lowestPercent)}  ·  Highest ${formatPercent(k.highestPercent)}`],
    ['Pass rate', formatPercent(k.passRate), passRateDeltaLabel(k.passRateDelta)],
    ['Students counted', String(k.includedCount), `of ${k.submittedCount} submitted  ·  ${k.studentCount} invited`],
    ['Average time', k.averageTimeMinutes === null ? '-' : `${Math.round(k.averageTimeMinutes)} min`, 'From start to submission'],
    ['Integrity alerts', String(k.alertCount), `${k.attemptsWithAlerts} student${k.attemptsWithAlerts === 1 ? '' : 's'} with alerts`],
  ]
  const gap = 10
  const width = (contentWidth(doc) - gap * 2) / 3
  const height = 62
  ensureSpace(doc, height * 2 + gap)
  const top = doc.y
  tiles.forEach((tile, index) => {
    const x = PAGE.left + (index % 3) * (width + gap)
    const y = top + Math.floor(index / 3) * (height + gap)
    drawKpiTile(doc, tile, x, y, width, height)
  })
  doc.x = PAGE.left
  doc.y = top + height * 2 + gap + 18
}

function drawKpiTile(doc: Doc, [label, value, hint]: [string, string, string], x: number, y: number, width: number, height: number): void {
  doc.roundedRect(x, y, width, height, 7).fillAndStroke('#FFFFFF', COLORS.line)
  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.muted).text(label.toUpperCase(), x + 12, y + 11, { characterSpacing: 0.8, lineBreak: false })
  doc.font('Helvetica-Bold').fontSize(18).fillColor(COLORS.evergreen).text(value, x + 12, y + 23, { lineBreak: false })
  doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.muted).text(hint, x + 12, y + 46, { width: width - 24, lineBreak: false, ellipsis: true })
}

function passRateDeltaLabel(delta: number | null): string {
  if (delta === null) return 'No previous exam to compare'
  const sign = delta > 0 ? '+' : ''
  return `${sign}${formatNumber(delta)} pts vs the previous exam`
}

/** A bar per 10% band, red below the pass mark and green from it, with the pass mark as a dashed line. */
function drawDistribution(doc: Doc, analytics: ExamAnalyticsResponse): void {
  const bands = analytics.distribution
  const width = contentWidth(doc)
  const chartHeight = 120
  const top = doc.y + 14
  const baseline = top + chartHeight
  const slot = width / bands.length
  const barWidth = slot * 0.62
  const most = Math.max(1, ...bands.map((band) => band.count))
  const passPercent = analytics.passRatio * 100

  drawGridLines(doc, top, baseline)
  bands.forEach((band, index) => {
    const x = PAGE.left + index * slot + (slot - barWidth) / 2
    const height = (chartHeight * band.count) / most
    const color = band.fromPercent >= passPercent ? COLORS.evergreen700 : COLORS.oxide
    if (height > 0) doc.roundedRect(x, baseline - height, barWidth, height, 2).fill(color)
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(band.count > 0 ? COLORS.ink : COLORS.lineStrong)
    doc.text(String(band.count), x - 4, baseline - height - 12, { width: barWidth + 8, align: 'center', lineBreak: false })
    doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.muted)
    doc.text(band.label, PAGE.left + index * slot, baseline + 6, { width: slot, align: 'center', lineBreak: false })
  })
  drawPassMarkLine(doc, top, baseline, PAGE.left + (passPercent / 10) * slot)
  drawDistributionLegend(doc, baseline + 26, Math.round(passPercent))
}

function drawGridLines(doc: Doc, top: number, baseline: number): void {
  const width = contentWidth(doc)
  doc.lineWidth(0.5).strokeColor(COLORS.line)
  for (const share of [0.5, 1]) {
    const y = baseline - (baseline - top) * share
    doc.moveTo(PAGE.left, y).lineTo(PAGE.left + width, y).dash(2, { space: 3 }).stroke().undash()
  }
  doc.moveTo(PAGE.left, baseline).lineTo(PAGE.left + width, baseline).lineWidth(0.8).strokeColor(COLORS.lineStrong).stroke()
}

function drawPassMarkLine(doc: Doc, top: number, baseline: number, x: number): void {
  doc.moveTo(x, top - 4).lineTo(x, baseline).lineWidth(1).strokeColor(COLORS.signal).dash(3, { space: 2 }).stroke().undash()
}

function drawDistributionLegend(doc: Doc, y: number, passPercent: number): void {
  const items: [string, string][] = [
    [COLORS.oxide, 'Below the pass mark'],
    [COLORS.evergreen700, 'At or above the pass mark'],
  ]
  let x = PAGE.left
  doc.font('Helvetica').fontSize(8)
  for (const [color, label] of items) {
    doc.roundedRect(x, y + 1, 8, 8, 2).fill(color)
    doc.fillColor(COLORS.muted).text(label, x + 13, y, { lineBreak: false })
    x += 13 + doc.widthOfString(label) + 22
  }
  doc.moveTo(x, y + 5).lineTo(x + 14, y + 5).lineWidth(1).strokeColor(COLORS.signal).dash(3, { space: 2 }).stroke().undash()
  doc.fillColor(COLORS.muted).text(`Pass mark (${passPercent}%)`, x + 19, y, { lineBreak: false })
  doc.x = PAGE.left
  doc.y = y + 30
}

/** The questions with the lowest correct rate: number, text, correct rate bar, average, discrimination. */
function drawHardestQuestions(doc: Doc, questions: readonly AnalyticsQuestionStat[]): void {
  const hardest = questions
    .filter((question) => question.correctRate !== null)
    .sort((a, b) => a.correctRate! - b.correctRate! || a.number - b.number)
    .slice(0, HARDEST_COUNT)
  if (hardest.length === 0) return drawEmpty(doc, 'No question was answered by a counted student.')

  const columns = withFlexColumn(doc, [
    { label: 'Q', width: 30 },
    { label: 'Question', width: 0 },
    { label: 'Fully correct', width: 116 },
    { label: 'Average', width: 64, align: 'right' },
    { label: 'Discrimination', width: 92, align: 'right' },
  ])
  drawTableHeader(doc, columns)
  hardest.forEach((question, index) => {
    const text = truncate(question.text, 160)
    doc.font('Helvetica').fontSize(9)
    const height = Math.max(26, doc.heightOfString(text, { width: columns[1]!.width - 8 }) + 14)
    if (ensureSpace(doc, height)) drawTableHeader(doc, columns)
    const top = startRow(doc, height, index)
    const x = columnStarts(columns)
    doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.evergreen).text(`Q${question.number}`, x[0]! + 8, top + 8, { lineBreak: false })
    doc.font('Helvetica').fontSize(9).fillColor(COLORS.ink).text(text, x[1]!, top + 8, { width: columns[1]!.width - 8 })
    drawBar(doc, x[2]!, top + 11, 72, 6, question.correctRate ?? 0, rateColor(question.correctRate ?? 0))
    doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.ink).text(formatPercent(question.correctRate), x[2]! + 78, top + 8, { lineBreak: false })
    cellRight(doc, `${formatNumber(question.averageScore ?? 0)} / ${formatNumber(question.points)}`, x[3]!, top + 8, columns[3]!.width)
    cellRight(doc, question.discrimination === null ? '-' : question.discrimination.toFixed(2), x[4]!, top + 8, columns[4]!.width)
    endRow(doc, top, height)
  })
  doc.y += 6
  doc.font('Helvetica').fontSize(7.5).fillColor(COLORS.muted)
  doc.text('Discrimination compares the best and the weakest students on a question: low or negative values point at an unclear question. It needs at least 5 attempts.', PAGE.left, doc.y, { width: contentWidth(doc) })
  doc.y += 10
}

/** One row per counted student: name and email, final score, percentage, alerts and the result. */
function drawStudents(doc: Doc, students: readonly ExportStudentRow[]): void {
  if (students.length === 0) return drawEmpty(doc, 'No student counted with these filters.')

  const columns = withFlexColumn(doc, [
    { label: '#', width: 28 },
    { label: 'Student', width: 0 },
    { label: 'Final score', width: 78, align: 'right' },
    { label: 'Percent', width: 58, align: 'right' },
    { label: 'Alerts', width: 50, align: 'right' },
    { label: 'Result', width: 82, align: 'center' },
  ])
  drawTableHeader(doc, columns)
  students.forEach((student, index) => {
    const height = 32
    if (ensureSpace(doc, height)) drawTableHeader(doc, columns)
    const top = startRow(doc, height, index)
    const x = columnStarts(columns)
    const { attempt } = student
    doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.muted).text(String(index + 1), x[0]! + 8, top + 11, { lineBreak: false })
    doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.ink).text(student.name, x[1]!, top + 6, { width: columns[1]!.width - 8, lineBreak: false, ellipsis: true })
    doc.font('Helvetica').fontSize(8).fillColor(COLORS.muted).text(student.email, x[1]!, top + 18, { width: columns[1]!.width - 8, lineBreak: false, ellipsis: true })
    doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.ink)
    cellRight(doc, `${formatNumber(attempt.finalScore)} / ${formatNumber(attempt.maxScore)}`, x[2]!, top + 11, columns[2]!.width)
    doc.font('Helvetica').fontSize(9).fillColor(COLORS.ink)
    cellRight(doc, formatPercent(attempt.percent), x[3]!, top + 11, columns[3]!.width)
    doc.fillColor(attempt.alerts > 0 ? COLORS.oxide : COLORS.muted)
    cellRight(doc, String(attempt.alerts), x[4]!, top + 11, columns[4]!.width)
    drawResultPill(doc, student, x[5]!, top + 9, columns[5]!.width)
    endRow(doc, top, height)
  })
}

function drawResultPill(doc: Doc, student: ExportStudentRow, x: number, y: number, width: number): void {
  const [text, tone] = student.attempt.cancelled
    ? (['Cancelled', 'warning'] as const)
    : student.passed
      ? (['Passed', 'success'] as const)
      : (['Not passed', 'danger'] as const)
  doc.font('Helvetica-Bold').fontSize(7.5)
  const pill = doc.widthOfString(text) + 12
  drawPill(doc, text, x + (width - pill) / 2, y, tone)
}

/** Gives the column with width 0 whatever space the others leave. */
function withFlexColumn(doc: Doc, columns: Column[]): Column[] {
  const fixed = columns.reduce((sum, column) => sum + column.width, 0)
  return columns.map((column) => (column.width === 0 ? { ...column, width: contentWidth(doc) - fixed } : column))
}

function columnStarts(columns: readonly Column[]): number[] {
  const starts: number[] = []
  let x = PAGE.left
  for (const column of columns) {
    starts.push(x)
    x += column.width
  }
  return starts
}

function drawTableHeader(doc: Doc, columns: readonly Column[]): void {
  const top = doc.y
  doc.roundedRect(PAGE.left, top, contentWidth(doc), 20, 4).fill(COLORS.evergreen50)
  const x = columnStarts(columns)
  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.evergreen700)
  columns.forEach((column, index) => {
    const align = column.align ?? 'left'
    // Same insets as the body cells: flex column flush, other left cells 8pt in, right cells 8pt from the edge.
    const left = align === 'left' && index !== 1 ? x[index]! + 8 : x[index]!
    const width = align === 'center' ? column.width : column.width - 8
    doc.text(column.label.toUpperCase(), left, top + 7, { width, align, characterSpacing: 0.6, lineBreak: false })
  })
  doc.x = PAGE.left
  doc.y = top + 22
}

/** Zebra background for odd rows; returns the row's top. */
function startRow(doc: Doc, height: number, index: number): number {
  const top = doc.y
  if (index % 2 === 1) doc.rect(PAGE.left, top, contentWidth(doc), height).fill(COLORS.surface2)
  return top
}

function endRow(doc: Doc, top: number, height: number): void {
  doc.moveTo(PAGE.left, top + height).lineTo(PAGE.left + contentWidth(doc), top + height).lineWidth(0.4).strokeColor(COLORS.line).stroke()
  doc.x = PAGE.left
  doc.y = top + height
}

function cellRight(doc: Doc, text: string, x: number, y: number, width: number): void {
  doc.text(text, x, y, { width: width - 8, align: 'right', lineBreak: false })
}

function drawEmpty(doc: Doc, text: string): void {
  doc.font('Helvetica-Oblique').fontSize(9.5).fillColor(COLORS.muted).text(text, PAGE.left, doc.y, { width: contentWidth(doc) })
  doc.y += 10
}

function rateColor(percent: number): string {
  if (percent >= 70) return COLORS.leaf
  if (percent >= 40) return COLORS.signal
  return COLORS.oxide
}

function scopeLabel(scope: string): string {
  if (scope === 'exclude_flagged') return 'Submitted, without flagged or cancelled attempts'
  if (scope === 'include_cancelled') return 'Every submitted attempt, cancelled ones included'
  return 'Every submitted attempt except cancelled ones'
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}
