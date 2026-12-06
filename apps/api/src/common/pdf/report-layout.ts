// Shared look of the PDF reports (student result, class statistics): brand bar, info grid, notices, footers.
// pdfkit's built-in Helvetica covers Latin text only; Arabic names or titles need an embedded TTF font later.
import PDFDocument from 'pdfkit'

export const COLORS = {
  ink: '#171B1A',
  ink2: '#3A4240',
  muted: '#5E6966',
  line: '#D9DEDB',
  lineStrong: '#BCC4C0',
  surface2: '#F8FAF9',
  evergreen: '#123F36',
  evergreen700: '#1B5347',
  evergreen100: '#E3EEEA',
  evergreen50: '#F0F6F4',
  signal: '#F2B705',
  signal100: '#FCF1CC',
  signalInk: '#6B5100',
  ocean: '#315E72',
  ocean100: '#E2ECF1',
  leaf: '#2F7258',
  leaf100: '#E1F0E9',
  oxide: '#B54235',
  oxide100: '#F7E3E0',
} as const

export const PAGE = {
  left: 48,
  right: 48,
  top: 44,
  bottom: 64,
} as const

export type Tone = 'info' | 'warning' | 'danger' | 'success'

const TONES: Record<Tone, { fill: string; accent: string; text: string }> = {
  info: { fill: COLORS.ocean100, accent: COLORS.ocean, text: COLORS.ink },
  warning: { fill: COLORS.signal100, accent: COLORS.signal, text: COLORS.signalInk },
  danger: { fill: COLORS.oxide100, accent: COLORS.oxide, text: COLORS.ink },
  success: { fill: COLORS.leaf100, accent: COLORS.leaf, text: COLORS.ink },
}

export interface Report {
  doc: PDFKit.PDFDocument
  /** Resolves with the file bytes once `finish` was called. */
  done: Promise<Buffer>
}

export interface InfoItem {
  label: string
  value: string
}

export function createReport(title: string): Report {
  const doc = new PDFDocument({
    size: 'A4',
    margins: PAGE,
    bufferPages: true,
    info: { Title: title, Author: 'Evalune', Producer: 'Evalune' },
  })
  const chunks: Buffer[] = []
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
  })
  return { doc, done }
}

export function contentWidth(doc: PDFKit.PDFDocument): number {
  return doc.page.width - PAGE.left - PAGE.right
}

export function pageBottom(doc: PDFKit.PDFDocument): number {
  return doc.page.height - PAGE.bottom
}

/** Starts a new page when fewer than `height` points are left. Returns true when it did. */
export function ensureSpace(doc: PDFKit.PDFDocument, height: number): boolean {
  if (doc.y + height <= pageBottom(doc)) return false
  doc.addPage()
  doc.x = PAGE.left
  doc.y = PAGE.top
  return true
}

/** The Evalune mark (doorway arch and check stroke) from packages/ui Logo.tsx, drawn at `size` points. */
export function drawLogoMark(doc: PDFKit.PDFDocument, x: number, y: number, size: number): void {
  doc.save()
  doc.translate(x, y).scale(size / 32)
  doc.lineWidth(3.25).lineCap('square').lineJoin('miter')
  doc.path('M6 28V13a10 10 0 0 1 20 0v3').stroke(COLORS.evergreen)
  doc.path('M12 20.5l4.5 4.5L28 13.5').stroke(COLORS.evergreen700)
  doc.restore()
}

/** Logo and wordmark on the left, the kind of document and its date on the right, then a rule. */
export function drawBrandBar(doc: PDFKit.PDFDocument, kind: string, dateLine: string): void {
  const top = PAGE.top
  const right = doc.page.width - PAGE.right
  drawLogoMark(doc, PAGE.left, top, 24)
  doc.font('Helvetica-Bold').fontSize(16).fillColor(COLORS.ink).text('Evalune', PAGE.left + 31, top + 5, { lineBreak: false })

  doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.evergreen700)
  doc.text(kind.toUpperCase(), PAGE.left, top + 3, { width: right - PAGE.left, align: 'right', characterSpacing: 1.2 })
  doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.muted)
  doc.text(dateLine, PAGE.left, top + 15, { width: right - PAGE.left, align: 'right' })

  const ruleY = top + 36
  doc.rect(PAGE.left, ruleY, contentWidth(doc), 2).fill(COLORS.evergreen)
  doc.x = PAGE.left
  doc.y = ruleY + 20
}

/** The document title and, under it, a muted line (the organization). */
export function drawTitle(doc: PDFKit.PDFDocument, title: string, subtitle: string): void {
  doc.font('Helvetica-Bold').fontSize(21).fillColor(COLORS.ink).text(title, PAGE.left, doc.y, { width: contentWidth(doc) })
  doc.moveDown(0.25)
  doc.font('Helvetica').fontSize(11).fillColor(COLORS.muted).text(subtitle, { width: contentWidth(doc) })
  doc.y += 16
}

/** A bordered box of label/value pairs, two per row. */
export function drawInfoGrid(doc: PDFKit.PDFDocument, items: readonly InfoItem[]): void {
  const padding = 14
  const gap = 20
  const width = contentWidth(doc)
  const columnWidth = (width - padding * 2 - gap) / 2
  const rows = chunk(items, 2)
  const rowHeights = rows.map((row) => Math.max(...row.map((item) => infoItemHeight(doc, item, columnWidth))))
  const boxHeight = padding * 2 + rowHeights.reduce((sum, height) => sum + height, 0) + (rows.length - 1) * 10

  ensureSpace(doc, boxHeight)
  const top = doc.y
  doc.roundedRect(PAGE.left, top, width, boxHeight, 8).fillAndStroke(COLORS.surface2, COLORS.line)

  let y = top + padding
  rows.forEach((row, index) => {
    row.forEach((item, column) => drawInfoItem(doc, item, PAGE.left + padding + column * (columnWidth + gap), y, columnWidth))
    y += rowHeights[index]! + 10
  })
  doc.x = PAGE.left
  doc.y = top + boxHeight + 18
}

function infoItemHeight(doc: PDFKit.PDFDocument, item: InfoItem, width: number): number {
  doc.font('Helvetica').fontSize(10)
  return 12 + doc.heightOfString(item.value, { width })
}

function drawInfoItem(doc: PDFKit.PDFDocument, item: InfoItem, x: number, y: number, width: number): void {
  doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.muted)
  doc.text(item.label.toUpperCase(), x, y, { width, characterSpacing: 0.8, lineBreak: false })
  doc.font('Helvetica').fontSize(10).fillColor(COLORS.ink).text(item.value, x, y + 11, { width })
}

/** A section heading with a short evergreen accent under it. */
export function drawSectionTitle(doc: PDFKit.PDFDocument, title: string, minFollowingHeight = 80): void {
  ensureSpace(doc, 36 + minFollowingHeight)
  doc.y += 6
  doc.font('Helvetica-Bold').fontSize(13).fillColor(COLORS.ink).text(title, PAGE.left, doc.y, { width: contentWidth(doc) })
  doc.rect(PAGE.left, doc.y + 3, 28, 2).fill(COLORS.signal)
  doc.x = PAGE.left
  doc.y += 16
}

/** A tinted box with a coloured left edge: a title line and a body. */
export function drawNotice(doc: PDFKit.PDFDocument, tone: Tone, title: string, body: string): void {
  const colors = TONES[tone]
  const width = contentWidth(doc)
  const textWidth = width - 32
  doc.font('Helvetica-Bold').fontSize(10)
  const titleHeight = doc.heightOfString(title, { width: textWidth })
  doc.font('Helvetica').fontSize(9.5)
  const bodyHeight = doc.heightOfString(body, { width: textWidth })
  const height = 24 + titleHeight + 3 + bodyHeight

  ensureSpace(doc, height)
  const top = doc.y
  doc.roundedRect(PAGE.left, top, width, height, 6).fill(colors.fill)
  doc.rect(PAGE.left, top, 4, height).fill(colors.accent)
  doc.font('Helvetica-Bold').fontSize(10).fillColor(colors.text).text(title, PAGE.left + 18, top + 12, { width: textWidth })
  doc.font('Helvetica').fontSize(9.5).fillColor(colors.text).text(body, PAGE.left + 18, doc.y + 3, { width: textWidth })
  doc.x = PAGE.left
  doc.y = top + height + 16
}

export function pillWidth(doc: PDFKit.PDFDocument, text: string): number {
  doc.font('Helvetica-Bold').fontSize(7.5)
  return doc.widthOfString(text) + 12
}

/** A small rounded label, e.g. "Passed". Returns its width. */
export function drawPill(doc: PDFKit.PDFDocument, text: string, x: number, y: number, tone: Tone): number {
  const colors = TONES[tone]
  const width = pillWidth(doc, text)
  doc.roundedRect(x, y, width, 13, 6.5).fill(colors.fill)
  doc.fillColor(colors.accent === COLORS.signal ? COLORS.signalInk : colors.accent)
  doc.text(text, x + 6, y + 3, { lineBreak: false })
  return width
}

/** A horizontal progress bar: track and fill (0-100). */
export function drawBar(doc: PDFKit.PDFDocument, x: number, y: number, width: number, height: number, percent: number, color: string): void {
  doc.roundedRect(x, y, width, height, height / 2).fill(COLORS.evergreen100)
  const filled = (width * Math.max(0, Math.min(100, percent))) / 100
  if (filled > 0) doc.roundedRect(x, y, Math.max(filled, height), height, height / 2).fill(color)
}

/** Writes "left text · Page n of N" at the bottom of every page. Call once, just before `doc.end()`. */
export function drawFooters(doc: PDFKit.PDFDocument, leftText: string): void {
  const range = doc.bufferedPageRange()
  for (let index = range.start; index < range.start + range.count; index++) {
    doc.switchToPage(index)
    drawFooter(doc, leftText, index - range.start + 1, range.count)
  }
}

function drawFooter(doc: PDFKit.PDFDocument, leftText: string, page: number, total: number): void {
  const y = doc.page.height - PAGE.bottom + 22
  const width = contentWidth(doc)
  // Writing inside the bottom margin would make pdfkit open a new page.
  doc.page.margins.bottom = 0
  doc.moveTo(PAGE.left, y).lineTo(PAGE.left + width, y).lineWidth(0.5).strokeColor(COLORS.line).stroke()
  doc.font('Helvetica').fontSize(8).fillColor(COLORS.muted)
  doc.text(leftText, PAGE.left, y + 9, { width: width - 80, lineBreak: false, ellipsis: true })
  doc.text(`Page ${page} of ${total}`, PAGE.left, y + 9, { width, align: 'right', lineBreak: false })
  doc.page.margins.bottom = PAGE.bottom
}

export function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, '')
}

export function formatPercent(value: number | null): string {
  return value === null ? '-' : `${formatNumber(Math.round(value * 10) / 10)}%`
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
  return `${formatDate(iso)}, ${time} UTC`
}

/** "12 Nov 2026, 09:00 - 11:00 UTC", or across days "12 Nov 2026, 09:00 UTC - 13 Nov 2026, 18:00 UTC". */
export function formatWindow(startsAt: string | null, endsAt: string | null): string {
  if (!startsAt) return 'Not scheduled'
  if (!endsAt) return `From ${formatDateTime(startsAt)}`
  if (formatDate(startsAt) !== formatDate(endsAt)) return `${formatDateTime(startsAt)} - ${formatDateTime(endsAt)}`
  const endTime = new Date(endsAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
  return `${formatDateTime(startsAt).replace(' UTC', '')} - ${endTime} UTC`
}

export function examTypeLabel(type: 'remote' | 'on_site'): string {
  return type === 'on_site' ? 'On-site' : 'Remote'
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const rows: T[][] = []
  for (let index = 0; index < items.length; index += size) rows.push(items.slice(index, index + size))
  return rows
}
