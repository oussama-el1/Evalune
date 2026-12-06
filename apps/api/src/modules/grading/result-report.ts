// Owner: Member 3
// US-39: the student's PDF report (decision G12). Scores and corrections come only from the published detail
// the student already receives as JSON, so the PDF never shows more than the page: with `score_only` there is
// no key, reference answer or comment. The context adds who and where (student, organization, group).
import type { StudentResultPublished, StudentResultQuestion } from '@evalune/contracts'
import {
  COLORS,
  PAGE,
  contentWidth,
  createReport,
  drawBrandBar,
  drawFooters,
  drawInfoGrid,
  drawNotice,
  drawPill,
  drawSectionTitle,
  drawTitle,
  ensureSpace,
  examTypeLabel,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatWindow,
  pillWidth,
  type InfoItem,
  type Tone,
} from '../../common/pdf/report-layout'

/** Who the report is for and where the exam comes from. */
export interface ResultReportContext {
  studentName: string
  studentEmail: string
  organizationName: string
  group: string | null
  generatedAt: Date
}

type Doc = PDFKit.PDFDocument

/** Room on the right of an option for its "Your choice" and "Correct answer" tags. */
const OPTION_TAG_SPACE = 150

const QUESTION_TYPES: Record<StudentResultQuestion['type'], string> = {
  qcm_single: 'Single choice',
  qcm_multiple: 'Multiple choice',
  short: 'Short answer',
}

export function renderResultReport(detail: StudentResultPublished, context: ResultReportContext): Promise<Buffer> {
  const { doc, done } = createReport(`Result: ${detail.exam.title}`)

  drawBrandBar(doc, 'Exam result report', `Generated ${formatDateTime(context.generatedAt.toISOString())}`)
  drawTitle(doc, detail.exam.title, context.organizationName)
  drawInfoGrid(doc, infoItems(detail, context))
  drawScorePanel(doc, detail)

  if (detail.score.cancelled) {
    drawNotice(
      doc,
      'danger',
      'Attempt cancelled',
      'This attempt was cancelled after an integrity review, so its final score is 0. Contact your teacher if you have a question.',
    )
  } else {
    drawQuestionSummary(doc, detail.questions)
    if (detail.visibility === 'score_only') {
      drawNotice(doc, 'info', 'Scores only', 'Your teacher shares the score of each question, but not the correct answers or comments.')
    }
    drawSectionTitle(doc, 'Question by question')
    detail.questions.forEach((question, index) => drawQuestion(doc, question, index === detail.questions.length - 1))
  }

  drawClosingNote(doc, detail)
  drawFooters(doc, `Evalune  ·  ${context.studentName}  ·  ${detail.exam.title}`)
  doc.end()
  return done
}

function infoItems(detail: StudentResultPublished, context: ResultReportContext): InfoItem[] {
  const items: InfoItem[] = [
    { label: 'Student', value: context.studentName },
    { label: 'Email', value: context.studentEmail },
    { label: 'Organization', value: context.organizationName },
    { label: 'Teacher', value: detail.teacherName },
  ]
  if (context.group) items.push({ label: 'Group', value: context.group })
  items.push(
    { label: 'Exam type', value: examTypeLabel(detail.exam.type) },
    { label: 'Exam window', value: formatWindow(detail.exam.windowStartsAt, detail.exam.windowEndsAt) },
    { label: 'Submitted', value: formatDateTime(detail.submittedAt) },
    { label: 'Results published', value: formatDateTime(detail.score.publishedAt) },
    { label: 'Corrections', value: detail.visibility === 'score_only' ? 'Not shared (scores only)' : 'Included' },
  )
  return items
}

/** The dark panel: final score and percentage on the left, how it is made on the right. */
function drawScorePanel(doc: Doc, detail: StudentResultPublished): void {
  const { score } = detail
  const width = contentWidth(doc)
  const height = 118
  ensureSpace(doc, height)
  const top = doc.y
  doc.roundedRect(PAGE.left, top, width, height, 10).fill(COLORS.evergreen)

  const left = PAGE.left + 24
  const percent = score.maxScore > 0 ? (score.finalScore / score.maxScore) * 100 : null
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#BFD6CF').text('FINAL SCORE', left, top + 20, { characterSpacing: 1.2, lineBreak: false })
  doc.font('Helvetica-Bold').fontSize(34).fillColor('#FFFFFF').text(formatNumber(score.finalScore), left, top + 36, { lineBreak: false })
  const scoreWidth = doc.widthOfString(formatNumber(score.finalScore))
  doc.font('Helvetica').fontSize(16).fillColor('#BFD6CF').text(` / ${formatNumber(score.maxScore)}`, left + scoreWidth, top + 50, { lineBreak: false })

  const barWidth = width / 2 - 84
  doc.roundedRect(left, top + 84, barWidth, 7, 3.5).fill(COLORS.evergreen700)
  if (percent !== null && percent > 0) doc.roundedRect(left, top + 84, Math.max(7, (barWidth * Math.min(100, percent)) / 100), 7, 3.5).fill(COLORS.signal)
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#FFFFFF').text(formatPercent(percent), left + barWidth + 8, top + 83, { lineBreak: false })

  drawBreakdown(doc, detail, PAGE.left + width / 2 + 16, top + 22, width / 2 - 40)
  doc.x = PAGE.left
  doc.y = top + height + 14
}

function drawBreakdown(doc: Doc, detail: StudentResultPublished, x: number, y: number, width: number): void {
  const { score } = detail
  const rows: [string, string][] = [
    ['Points earned', `${formatNumber(score.totalScore)} / ${formatNumber(score.maxScore)}`],
    score.cancelled
      ? ['Integrity decision', 'Cancelled']
      : ['Penalty', score.penaltyPoints > 0 ? `-${formatNumber(score.penaltyPoints)}` : 'None'],
  ]
  rows.forEach(([label, value], index) => breakdownRow(doc, label, value, x, y + index * 22, width, false))
  doc.moveTo(x, y + 47).lineTo(x + width, y + 47).lineWidth(0.6).strokeColor('#3C6A60').stroke()
  breakdownRow(doc, 'Final score', `${formatNumber(score.finalScore)} / ${formatNumber(score.maxScore)}`, x, y + 56, width, true)
}

function breakdownRow(doc: Doc, label: string, value: string, x: number, y: number, width: number, strong: boolean): void {
  doc.font(strong ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor(strong ? '#FFFFFF' : '#BFD6CF')
  doc.text(label, x, y, { width, lineBreak: false })
  doc.font('Helvetica-Bold').fillColor('#FFFFFF').text(value, x, y, { width, align: 'right', lineBreak: false })
}

/** Four small tiles: how many questions, and how many got full, partial or no points. */
function drawQuestionSummary(doc: Doc, questions: readonly StudentResultQuestion[]): void {
  const full = questions.filter((question) => scoreTone(question) === 'success').length
  const none = questions.filter((question) => scoreTone(question) === 'danger').length
  const tiles: [string, number, string][] = [
    ['Questions', questions.length, COLORS.ink],
    ['Full marks', full, COLORS.leaf],
    ['Partial marks', questions.length - full - none, COLORS.signalInk],
    ['No points', none, COLORS.oxide],
  ]
  const gap = 10
  const tileWidth = (contentWidth(doc) - gap * 3) / 4
  ensureSpace(doc, 52)
  const top = doc.y
  tiles.forEach(([label, value, color], index) => {
    const x = PAGE.left + index * (tileWidth + gap)
    doc.roundedRect(x, top, tileWidth, 46, 7).fillAndStroke('#FFFFFF', COLORS.line)
    doc.font('Helvetica-Bold').fontSize(16).fillColor(color).text(String(value), x + 12, top + 9, { lineBreak: false })
    doc.font('Helvetica').fontSize(8).fillColor(COLORS.muted).text(label, x + 12, top + 30, { lineBreak: false })
  })
  doc.x = PAGE.left
  doc.y = top + 46 + 18
}

function drawQuestion(doc: Doc, question: StudentResultQuestion, last: boolean): void {
  const width = contentWidth(doc)
  doc.font('Helvetica-Bold').fontSize(10.5)
  const textHeight = doc.heightOfString(question.text, { width })
  const optionsHeight = question.type === 'short' ? 40 : question.options.reduce((sum, option) => sum + optionHeight(doc, option.text), 0)
  const blockHeight = 32 + textHeight + optionsHeight
  ensureSpace(doc, blockHeight < pageHeight(doc) ? blockHeight : 120)

  drawQuestionHeader(doc, question)
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor(COLORS.ink).text(question.text, PAGE.left, doc.y, { width })
  doc.y += 8

  if (question.type === 'short') drawShortAnswer(doc, question)
  else drawOptions(doc, question)
  if (question.comment) drawTextBox(doc, "Teacher's comment", question.comment, COLORS.signal100, COLORS.signal)

  if (!last) {
    doc.y += 6
    doc.moveTo(PAGE.left, doc.y).lineTo(PAGE.left + width, doc.y).lineWidth(0.5).strokeColor(COLORS.line).stroke()
    doc.y += 14
  }
}

/** "Q3  Multiple choice" on the left and the score pill on the right. */
function drawQuestionHeader(doc: Doc, question: StudentResultQuestion): void {
  const top = doc.y
  const label = `Q${question.number}`
  doc.font('Helvetica-Bold').fontSize(8.5)
  const badgeWidth = doc.widthOfString(label) + 14
  doc.roundedRect(PAGE.left, top, badgeWidth, 16, 4).fill(COLORS.evergreen)
  doc.fillColor('#FFFFFF').text(label, PAGE.left + 7, top + 4.5, { lineBreak: false })
  doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.muted).text(QUESTION_TYPES[question.type], PAGE.left + badgeWidth + 8, top + 4.5, { lineBreak: false })

  const scoreText = `${formatNumber(question.score)} / ${formatNumber(question.points)} pts`
  const right = PAGE.left + contentWidth(doc)
  drawPill(doc, scoreText, right - pillWidth(doc, scoreText), top + 1.5, scoreTone(question))
  doc.x = PAGE.left
  doc.y = top + 24
}

/** Every option, the student's choice marked; with corrections, the right ones in green. */
function drawOptions(doc: Doc, question: StudentResultQuestion): void {
  const selected = new Set(question.selectedOptionIds)
  const correct = question.correctOptionIds ? new Set(question.correctOptionIds) : null
  const textX = PAGE.left + 24

  for (const option of question.options) {
    const isSelected = selected.has(option.id)
    const isCorrect = correct?.has(option.id) ?? false
    const height = optionHeight(doc, option.text)
    ensureSpace(doc, height)
    doc.font(isCorrect ? 'Helvetica-Bold' : 'Helvetica').fontSize(10)
    const top = doc.y

    drawChoiceMarker(doc, question.type === 'qcm_multiple', PAGE.left + 8, top + 1, isSelected)
    doc.fillColor(isCorrect ? COLORS.leaf : COLORS.ink).text(option.text, textX, top, { width: optionTextWidth(doc) })
    drawOptionTags(doc, top - 1, isSelected, isCorrect, correct !== null)
    doc.x = PAGE.left
    doc.y = top + height
  }
  if (selected.size === 0) drawMutedLine(doc, 'No answer was given.')
  doc.y += 4
}

function optionTextWidth(doc: Doc): number {
  return contentWidth(doc) - 24 - OPTION_TAG_SPACE
}

function optionHeight(doc: Doc, text: string): number {
  doc.font('Helvetica-Bold').fontSize(10)
  return Math.max(14, doc.heightOfString(text, { width: optionTextWidth(doc) })) + 6
}

function drawChoiceMarker(doc: Doc, square: boolean, x: number, y: number, filled: boolean): void {
  doc.lineWidth(1).strokeColor(filled ? COLORS.evergreen : COLORS.lineStrong)
  if (square) doc.roundedRect(x, y, 9, 9, 2).stroke()
  else doc.circle(x + 4.5, y + 4.5, 4.5).stroke()
  if (!filled) return
  if (square) doc.roundedRect(x + 2, y + 2, 5, 5, 1).fill(COLORS.evergreen)
  else doc.circle(x + 4.5, y + 4.5, 2.5).fill(COLORS.evergreen)
}

/** Right-aligned tags: "Correct answer" and "Your choice" (red when the choice is wrong). */
function drawOptionTags(doc: Doc, y: number, selected: boolean, correct: boolean, keyShown: boolean): void {
  const tags: [string, Tone][] = []
  if (selected) tags.push(['Your choice', !keyShown ? 'info' : correct ? 'success' : 'danger'])
  if (correct) tags.push(['Correct answer', 'success'])
  let right = PAGE.left + contentWidth(doc)
  for (const [text, tone] of tags.reverse()) {
    right -= pillWidth(doc, text)
    drawPill(doc, text, right, y, tone)
    right -= 6
  }
}

function drawShortAnswer(doc: Doc, question: StudentResultQuestion): void {
  const answer = question.answerText?.trim()
  if (answer) drawTextBox(doc, 'Your answer', answer, COLORS.surface2, COLORS.lineStrong)
  else drawMutedLine(doc, 'No answer was given.')
  if (question.referenceAnswer) drawTextBox(doc, 'Reference answer', question.referenceAnswer, COLORS.leaf100, COLORS.leaf)
}

/** A small capital label, then the text in a tinted box with a coloured left edge. */
function drawTextBox(doc: Doc, label: string, text: string, fill: string, accent: string): void {
  const width = contentWidth(doc)
  const textWidth = width - 28
  doc.font('Helvetica').fontSize(10)
  const textHeight = doc.heightOfString(text, { width: textWidth })
  const height = textHeight + 34
  const fitsOnePage = height < pageHeight(doc)
  ensureSpace(doc, fitsOnePage ? height : 60)

  const top = doc.y
  if (fitsOnePage) {
    doc.roundedRect(PAGE.left, top, width, height, 5).fill(fill)
    doc.rect(PAGE.left, top, 3, height).fill(accent)
  }
  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.muted).text(label.toUpperCase(), PAGE.left + 14, top + 10, { characterSpacing: 0.8 })
  doc.font('Helvetica').fontSize(10).fillColor(COLORS.ink).text(text, PAGE.left + 14, top + 22, { width: textWidth })
  doc.x = PAGE.left
  doc.y = fitsOnePage ? top + height + 8 : doc.y + 8
}

function drawMutedLine(doc: Doc, text: string): void {
  ensureSpace(doc, 16)
  doc.font('Helvetica-Oblique').fontSize(9.5).fillColor(COLORS.muted).text(text, PAGE.left, doc.y, { width: contentWidth(doc) })
  doc.y += 4
}

function drawClosingNote(doc: Doc, detail: StudentResultPublished): void {
  const text =
    `This report shows the results ${detail.teacherName} published on ${formatDate(detail.score.publishedAt)}. ` +
    'It holds the same information as your results page in Evalune. Times are in UTC.'
  doc.font('Helvetica').fontSize(8.5)
  ensureSpace(doc, doc.heightOfString(text, { width: contentWidth(doc) }) + 24)
  doc.y += 14
  doc.fillColor(COLORS.muted).text(text, PAGE.left, doc.y, { width: contentWidth(doc) })
}

function scoreTone(question: StudentResultQuestion): Tone {
  if (question.points > 0 && question.score >= question.points) return 'success'
  if (question.score > 0) return 'warning'
  return 'danger'
}

function pageHeight(doc: Doc): number {
  return doc.page.height - PAGE.top - PAGE.bottom
}
