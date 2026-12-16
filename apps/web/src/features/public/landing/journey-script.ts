/*
 * The hero demo follows one question from the Word file to the published grade. This file holds
 * its timeline and text; the component only reads from it. Times are in milliseconds.
 */

export type StageKey = 'import' | 'exam' | 'grading' | 'results'

export type Stage = {
  key: StageKey
  label: string
  view: string
  start: number
  /** A moment where the stage is complete: shown when the visitor jumps here while the demo is paused. */
  complete: number
  caption: string
}

export const STAGES: Stage[] = [
  {
    key: 'import',
    label: 'Import',
    view: 'Teacher · Import',
    start: 0,
    complete: 5600,
    caption: 'Evalune reads the Word file. The teacher checks the question before it is saved.',
  },
  {
    key: 'exam',
    label: 'Exam',
    view: 'Student · Exam',
    start: 6000,
    complete: 12600,
    caption: 'The student answers in fullscreen. Every change is saved on the server.',
  },
  {
    key: 'grading',
    label: 'Grading',
    view: 'Teacher · Grading',
    start: 13000,
    complete: 20800,
    caption: 'AI suggests a score and a reason. The teacher decides. Pick a score to try it.',
  },
  {
    key: 'results',
    label: 'Results',
    view: 'Student · Results',
    start: 21000,
    complete: 26400,
    caption: 'Once the teacher publishes, the student sees the score for every question.',
  },
]

export const LOOP_MS = 27000

export function stageAt(t: number): Stage {
  let current = STAGES[0]
  for (const stage of STAGES) {
    if (t >= stage.start) current = stage
  }
  return current
}

export function stageByKey(key: StageKey): Stage {
  return STAGES.find((stage) => stage.key === key) ?? STAGES[0]
}

/* Import: the three lines of the template, read one after the other. */

export const docxLines = [
  '3. Explain what the TCP three-way handshake does. [3 points]',
  'Type: short',
  'Reference: The client and server exchange SYN, SYN-ACK and ACK to agree on sequence numbers and open the connection.',
]

const FIRST_LINE_AT = 700
const LINE_MS = 900
export const CONFIRM_AT = 3700
export const SAVED_AT = 4300

/** -1 before the first line, then the index of the line being read; docxLines.length once all are read. */
export function lineBeingRead(u: number) {
  if (u < FIRST_LINE_AT) return -1
  return Math.min(docxLines.length, Math.floor((u - FIRST_LINE_AT) / LINE_MS))
}

/* Exam: the student types an answer while the server clock runs. */

export const question = { number: 3, of: 20, points: 3, text: 'Explain what the TCP three-way handshake does.' }

export const studentAnswer =
  'The client sends SYN, the server replies SYN-ACK, then the client sends ACK. After that the connection is open.'

const TYPING_STARTS_AT = 800
const MS_PER_CHARACTER = 42
const EXAM_SECONDS_LEFT = 24 * 60 + 51

export function typedLength(u: number) {
  const typed = Math.floor((u - TYPING_STARTS_AT) / MS_PER_CHARACTER)
  return Math.min(studentAnswer.length, Math.max(0, typed))
}

export function clockAt(u: number) {
  const left = EXAM_SECONDS_LEFT - Math.floor(u / 1000)
  const minutes = String(Math.floor(left / 60)).padStart(2, '0')
  const seconds = String(left % 60).padStart(2, '0')
  return `${minutes}:${seconds}`
}

/* Grading: the AI suggestion streams in, then the teacher's pen writes the score. */

export const suggestion = {
  score: 2,
  confidence: 'Medium',
  reason: 'Names SYN, SYN-ACK and ACK in order, but not that both sides agree on sequence numbers.',
}

export const SUGGESTION_AT = 500
const REASON_STARTS_AT = 900
const MS_PER_WORD = 120
/** When the teacher's decision is written if the visitor has not picked a score. */
export const DECISION_AT = 4400

export function reasonSoFar(u: number) {
  const words = suggestion.reason.split(' ')
  const shown = Math.max(0, Math.floor((u - REASON_STARTS_AT) / MS_PER_WORD))
  return words.slice(0, shown).join(' ')
}

/* Results: question 3 counts with the score the teacher chose. */

export const resultRows = [
  { label: 'Q1 · Multiple choice', score: 2, out: 2 },
  { label: 'Q2 · Multiple choice', score: 0, out: 2 },
  { label: 'Q4 to Q20 · 17 questions', score: 11, out: 13 },
]

export const classAverage = '12.7'

export function totalWith(questionThreeScore: number) {
  return resultRows.reduce((sum, row) => sum + row.score, 0) + questionThreeScore
}
