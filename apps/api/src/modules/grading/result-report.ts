// Owner: Member 3
// US-39: the student's PDF report (decision G12). It is drawn only from the published detail the student
// already receives as JSON, so the PDF can never show more than the page: with `score_only` the detail has no
// key, reference answer or comment, and neither does the PDF. US-40's export job can reuse this renderer.
import PDFDocument from 'pdfkit'
import type { StudentResultPublished, StudentResultQuestion } from '@evalune/contracts'

const MUTED = '#5b6472'
const GOOD = '#2f7d4f'

export function renderResultReport(detail: StudentResultPublished): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Result: ${detail.exam.title}`, Producer: 'Evalune' } })
  const chunks: Buffer[] = []
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
  })

  const { exam, score } = detail
  doc.font('Helvetica-Bold').fontSize(20).fillColor('black').text(exam.title)
  doc
    .moveDown(0.3)
    .font('Helvetica')
    .fontSize(10)
    .fillColor(MUTED)
    .text(`Published ${formatDate(score.publishedAt)} by ${detail.teacherName} · Submitted ${formatDate(detail.submittedAt)}`)

  doc.moveDown(1).font('Helvetica-Bold').fontSize(28).fillColor('black').text(`${formatScore(score.finalScore)} / ${formatScore(score.maxScore)}`)
  const details: string[] = [`Points: ${formatScore(score.totalScore)}`]
  if (score.penaltyPoints > 0) details.push(`Penalty: -${formatScore(score.penaltyPoints)}`)
  doc.font('Helvetica').fontSize(10).fillColor(MUTED).text(details.join(' · '))

  if (score.cancelled) {
    doc
      .moveDown(1)
      .fontSize(11)
      .fillColor('black')
      .text('This attempt was cancelled after an integrity review, so its final score is 0. Contact your teacher if you have a question.')
  } else {
    doc.moveDown(1.2).font('Helvetica-Bold').fontSize(13).fillColor('black').text('Per-question results')
    for (const question of detail.questions) drawQuestion(doc, question)
  }

  doc.end()
  return done
}

function drawQuestion(doc: PDFKit.PDFDocument, question: StudentResultQuestion): void {
  doc.moveDown(0.8)
  doc.font('Helvetica-Bold').fontSize(11).fillColor('black').text(`${question.number}. ${question.text}`, { continued: false })
  doc.font('Helvetica').fontSize(10).fillColor(MUTED).text(`Score: ${formatScore(question.score)} / ${formatScore(question.points)}`)

  doc.fillColor('black')
  if (question.type === 'short') {
    doc.text(`Your answer: ${question.answerText?.trim() || '(no answer)'}`)
    if (question.referenceAnswer) doc.fillColor(GOOD).text(`Reference answer: ${question.referenceAnswer}`)
  } else {
    const chosen = optionTexts(question, question.selectedOptionIds)
    doc.text(`Your answer: ${chosen || '(no answer)'}`)
    if (question.correctOptionIds) doc.fillColor(GOOD).text(`Correct answer: ${optionTexts(question, question.correctOptionIds)}`)
  }
  if (question.comment) doc.fillColor(MUTED).text(`Teacher's comment: ${question.comment}`)
}

function optionTexts(question: StudentResultQuestion, ids: readonly string[]): string {
  const wanted = new Set(ids)
  return question.options
    .filter((option) => wanted.has(option.id))
    .map((option) => option.text)
    .join(', ')
}

function formatScore(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2)
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}
