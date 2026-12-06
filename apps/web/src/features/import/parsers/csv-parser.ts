import { MAX_IMPORT_SAVE_QUESTIONS } from '@evalune/contracts'
import { emptyRawQuestion, letter, toImportRow, type ImportRow, type RawQuestion } from '../import-row'

/** The columns of docs/features.md. Only `type` and `question` are required. */
const OPTION_COLUMNS = ['option_a', 'option_b', 'option_c', 'option_d', 'option_e', 'option_f']
const KNOWN_COLUMNS = ['type', 'question', ...OPTION_COLUMNS, 'correct', 'reference_answer', 'points', 'tags', 'difficulty']
const REQUIRED_COLUMNS = ['type', 'question']

export class ImportFileError extends Error {}

export function parseCsvRows(content: string): ImportRow[] {
  const table = parseCsvTable(content.replace(/^﻿/, '')).filter((cells) => cells.some((cell) => cell.trim() !== ''))
  if (table.length === 0) throw new ImportFileError('The CSV file is empty.')

  const columns = readHeader(table[0])
  const body = table.slice(1)
  if (body.length === 0) throw new ImportFileError('The CSV file has a header but no questions.')
  if (body.length > MAX_IMPORT_SAVE_QUESTIONS) {
    throw new ImportFileError(`The file has ${body.length} questions. Import at most ${MAX_IMPORT_SAVE_QUESTIONS} at a time.`)
  }
  return body.map((cells) => toImportRow(readRow(cells, columns)))
}

function readHeader(cells: readonly string[]): string[] {
  const columns = cells.map((cell) => cell.trim().toLowerCase())
  const unknown = columns.filter((column) => !KNOWN_COLUMNS.includes(column))
  if (unknown.length > 0) {
    throw new ImportFileError(`Unknown column "${unknown[0]}". The columns are: ${KNOWN_COLUMNS.join(', ')}.`)
  }
  const repeated = columns.find((column, index) => columns.indexOf(column) !== index)
  if (repeated) throw new ImportFileError(`The column "${repeated}" appears twice.`)
  const missing = REQUIRED_COLUMNS.filter((column) => !columns.includes(column))
  if (missing.length > 0) throw new ImportFileError(`The first line must name the columns. Missing: ${missing.join(', ')}.`)
  return columns
}

function readRow(cells: readonly string[], columns: readonly string[]): RawQuestion {
  const cell = (column: string) => (cells[columns.indexOf(column)] ?? '').trim()
  const raw = emptyRawQuestion()
  raw.type = cell('type')
  raw.text = cell('question')
  raw.options = readOptions(cell, raw.problems)
  raw.correct = splitList(cell('correct'))
  raw.referenceAnswer = cell('reference_answer')
  raw.points = cell('points')
  raw.tags = splitList(cell('tags'), ';')
  raw.difficulty = cell('difficulty')
  if (cells.slice(columns.length).some((extra) => extra.trim() !== '')) {
    raw.problems.push(`This row has more cells than the ${columns.length} columns. Check for a comma that needs quotes.`)
  }
  return raw
}

/** Options fill from A; a gap such as A, B, D would change the answer letters, so it is reported. */
function readOptions(cell: (column: string) => string, problems: string[]): string[] {
  const values = OPTION_COLUMNS.map(cell)
  while (values.length > 0 && values.at(-1) === '') values.pop()
  const options = values
  const gap = options.findIndex((value) => value === '')
  if (gap >= 0) problems.push(`Option ${letter(gap)} is empty but a later option is filled.`)
  return options
}

function splitList(value: string, separator: RegExp | string = /[;,\s]+/): string[] {
  return value.split(separator).map((item) => item.trim()).filter(Boolean)
}

/** Reads quoted fields, doubled quotes and line breaks inside quotes (Member 3's reader). */
export function parseCsvTable(content: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let insideQuotes = false

  function finishField() {
    row.push(field)
    field = ''
  }

  function finishRow() {
    finishField()
    rows.push(row)
    row = []
  }

  for (let index = 0; index < content.length; index += 1) {
    const character = content[index]

    if (insideQuotes) {
      if (character === '"') {
        if (content[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          insideQuotes = false
        }
      } else {
        field += character
      }

      continue
    }

    if (character === '"' && field === '') {
      insideQuotes = true
    } else if (character === ',') {
      finishField()
    } else if (character === '\n' || character === '\r') {
      finishRow()

      if (character === '\r' && content[index + 1] === '\n') {
        index += 1
      }
    } else {
      field += character
    }
  }

  if (insideQuotes) {
    throw new ImportFileError('The CSV has a quote (") that is never closed.')
  }

  if (field !== '' || row.length > 0) {
    finishRow()
  }

  return rows
}
