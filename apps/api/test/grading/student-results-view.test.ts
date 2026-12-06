import assert from 'node:assert/strict'
import { it } from 'node:test'
import { reportFileName } from '../../src/modules/grading/student-results.controller'
import { studentResultState, toStudentQuestion, type QuestionInput } from '../../src/modules/grading/student-results-view'

it('makes a result published only when the frozen row exists', () => {
  assert.equal(studentResultState('in_review', true), 'published')
  for (const status of ['open', 'closed', 'in_review'] as const) assert.equal(studentResultState(status, false), 'pending')
  assert.equal(studentResultState('cancelled', false), 'not_published')
  assert.equal(studentResultState('results_published', false), 'not_published')
})

const input: QuestionInput = {
  questionId: 'q',
  question: {
    type: 'qcm_multiple',
    text: 'Primes?',
    options: [{ id: 'a', text: '2' }, { id: 'b', text: '3' }, { id: 'c', text: '4' }],
    correctOptionIds: ['a', 'b'],
    partialCredit: true,
    points: 2,
    referenceAnswer: null,
    gradingNotes: 'internal notes',
  },
  optionOrder: ['c', 'a', 'b'],
  answer: { selectedOptionIds: ['a'], text: null },
  grade: { finalScore: 0.5, comment: 'Half right.' },
}

it('leaves the corrections out with score_only', () => {
  const view = toStudentQuestion(input, 3, 'score_only')
  assert.deepEqual(view, {
    number: 3,
    questionId: 'q',
    type: 'qcm_multiple',
    text: 'Primes?',
    points: 2,
    score: 0.5,
    options: [{ id: 'c', text: '4' }, { id: 'a', text: '2' }, { id: 'b', text: '3' }],
    selectedOptionIds: ['a'],
    answerText: null,
  })
})

it('adds the key, the reference answer and the comment with score_and_corrections', () => {
  const view = toStudentQuestion(input, 1, 'score_and_corrections')
  assert.deepEqual(view.correctOptionIds, ['a', 'b'])
  assert.equal(view.referenceAnswer, null)
  assert.equal(view.comment, 'Half right.')
  assert.ok(!('gradingNotes' in view))
})

it('scores an unanswered, ungraded question 0', () => {
  const view = toStudentQuestion({ ...input, answer: null, grade: null, optionOrder: [] }, 1, 'score_and_corrections')
  assert.deepEqual([view.score, view.selectedOptionIds, view.answerText, view.comment], [0, [], null, null])
  assert.deepEqual(view.options.map((option) => option.id), ['a', 'b', 'c'])
})

it('builds an ASCII report file name', () => {
  assert.equal(reportFileName('Biologie : Contrôle n°2'), 'result-biologie-controle-n2.pdf')
  assert.equal(reportFileName('امتحان'), 'result-exam.pdf')
})
