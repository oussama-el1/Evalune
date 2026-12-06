import mammoth from 'mammoth'
import { MAX_IMPORT_SAVE_QUESTIONS } from '@evalune/contracts'
import { emptyRawQuestion, toImportRow, type ImportRow, type RawQuestion } from '../import-row'
import { ImportFileError } from './csv-parser'

const QUESTION_LINE = /^(\d+)[.)]\s+(.*?)(?:\s*\[\s*([^\]]*?)\s*points?\s*\])?\s*$/i
const OPTION_LINE = /^([A-Fa-f])[).](?:\s+(.*))?$/
const FIELD_LINE = /^(answer|type|reference|difficulty|tags)\s*:\s*(.*)$/i
const POINTS_AT_END = /^(.*?)\s*\[\s*([^\]]*?)\s*points?\s*\]\s*$/i
const NO_POINTS = 'No points found, so it counts 1 point.'

/** What the last line filled, so a following plain line can continue it. */
type Continues = 'text' | 'reference' | 'nothing'

type Reading = { raw: RawQuestion; number: number; continues: Continues }

export async function parseDocxFile(file: File): Promise<ImportRow[]> {
  let html: string
  try {
    const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })
    html = value
  } catch {
    throw new ImportFileError('This file is not a Word document (.docx) that can be opened.')
  }
  return parseDocxText(htmlToText(html))
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' }

/** Mammoth's plain-text mode drops Shift+Enter breaks, so read its HTML: each paragraph and break is a line. */
export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>|<\/(p|li|h\d|td|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_match, name: string) => ENTITIES[name] ?? '')
}

/** Reads the template of docs/features.md. Lines before question 1 (a title, instructions) are skipped. */
export function parseDocxText(text: string): ImportRow[] {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const questions: Reading[] = []

  for (const line of lines) {
    const start = QUESTION_LINE.exec(line)
    if (start) {
      questions.push(startQuestion(start, questions.at(-1)?.number))
      continue
    }
    const current = questions.at(-1)
    if (current) readLine(current, line)
  }

  if (questions.length === 0) {
    throw new ImportFileError(
      'No numbered questions found: this file does not follow the DOCX template. Download the template below '
      + 'and start each question with its number, like "1. What is…". Word\'s automatic list numbering is not read.',
    )
  }
  if (questions.length > MAX_IMPORT_SAVE_QUESTIONS) {
    throw new ImportFileError(`The file has ${questions.length} questions. Import at most ${MAX_IMPORT_SAVE_QUESTIONS} at a time.`)
  }
  return questions.map(({ raw }) => toImportRow(withPointsNote(raw)))
}

function withPointsNote(raw: RawQuestion): RawQuestion {
  if (!raw.points) raw.notes.unshift(NO_POINTS)
  return raw
}

function startQuestion(match: RegExpExecArray, previousNumber: number | undefined): Reading {
  const number = Number(match[1])
  const raw = emptyRawQuestion()
  raw.text = match[2] ?? ''
  raw.points = match[3] ?? ''
  if (previousNumber !== undefined && number !== previousNumber + 1) {
    raw.notes.push(`The numbering jumps from ${previousNumber} to ${number}. Check that no question is missing.`)
  }
  return { raw, number, continues: 'text' }
}

function readLine(reading: Reading, line: string): void {
  const { raw } = reading
  const option = OPTION_LINE.exec(line)
  if (option) {
    raw.options.push(option[2] ?? '')
    reading.continues = 'nothing'
    return
  }

  const field = FIELD_LINE.exec(line)
  if (field) {
    readField(reading, (field[1] ?? '').toLowerCase(), (field[2] ?? '').trim())
    return
  }

  if (reading.continues === 'text') continueText(raw, line)
  else if (reading.continues === 'reference') raw.referenceAnswer = `${raw.referenceAnswer}\n${line}`
  else raw.problems.push(`This line was not understood: "${line}".`)
}

/** A question over several lines may give its points at the end of its last line. */
function continueText(raw: RawQuestion, line: string): void {
  const points = raw.points ? null : POINTS_AT_END.exec(line)
  raw.text = `${raw.text}\n${points ? points[1] : line}`
  if (points) raw.points = points[2] ?? ''
}

function readField(reading: Reading, name: string, value: string): void {
  const { raw } = reading
  reading.continues = name === 'reference' ? 'reference' : 'nothing'
  if (name === 'answer') raw.correct = value.split(/[;,\s]+/).filter(Boolean)
  if (name === 'type') raw.type = value
  if (name === 'reference') raw.referenceAnswer = value
  if (name === 'difficulty') raw.difficulty = value
  if (name === 'tags') raw.tags = value.split(';').map((tag) => tag.trim()).filter(Boolean)
}
