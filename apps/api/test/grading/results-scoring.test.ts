import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { computeAttemptResult, scoreBands } from '../../src/modules/grading/results-scoring'

const points = new Map([['q1', 1], ['q2', 2], ['q3', 4]])
const base = { attemptId: 'a', studentId: 's', questionIds: ['q1', 'q2', 'q3'], points }

describe('computeAttemptResult', () => {
  it('adds the final scores and the frozen points', () => {
    const result = computeAttemptResult({ ...base, finalScores: new Map([['q1', 1], ['q2', 1.5], ['q3', 3.25]]) })
    assert.deepEqual(result, {
      attemptId: 'a', studentId: 's', totalScore: 5.75, maxScore: 7, penaltyPoints: 0, finalScore: 5.75, cancelled: false,
    })
  })

  it('counts an unanswered question as 0 but keeps its points in the maximum', () => {
    const result = computeAttemptResult({ ...base, finalScores: new Map([['q1', 1]]) })
    assert.equal(result.totalScore, 1)
    assert.equal(result.maxScore, 7)
  })

  it('uses only the questions the attempt was given (question pool)', () => {
    const result = computeAttemptResult({ ...base, questionIds: ['q1', 'q3'], finalScores: new Map([['q1', 1], ['q2', 2]]) })
    assert.equal(result.maxScore, 5)
    assert.equal(result.totalScore, 1, 'a grade for a question outside the attempt is ignored')
  })

  it('subtracts a penalty, never below 0', () => {
    const scores = new Map([['q1', 1], ['q2', 2]])
    const penalty = computeAttemptResult({ ...base, finalScores: scores, decision: { decision: 'penalty', penaltyPoints: 1.5 } })
    assert.deepEqual([penalty.totalScore, penalty.penaltyPoints, penalty.finalScore], [3, 1.5, 1.5])
    const big = computeAttemptResult({ ...base, finalScores: scores, decision: { decision: 'penalty', penaltyPoints: 10 } })
    assert.equal(big.finalScore, 0)
  })

  it('gives a cancelled attempt a final score of 0 and keeps its total for the record', () => {
    const result = computeAttemptResult({ ...base, finalScores: new Map([['q1', 1]]), decision: { decision: 'cancel', penaltyPoints: null } })
    assert.deepEqual([result.totalScore, result.finalScore, result.cancelled], [1, 0, true])
  })

  it('ignores an accept decision', () => {
    const result = computeAttemptResult({ ...base, finalScores: new Map([['q1', 1]]), decision: { decision: 'accept', penaltyPoints: null } })
    assert.deepEqual([result.finalScore, result.penaltyPoints, result.cancelled], [1, 0, false])
  })
})

describe('scoreBands', () => {
  it('puts each final score in a band of the maximum and leaves cancelled attempts out', () => {
    const bands = scoreBands([
      { finalScore: 0, maxScore: 10, cancelled: false },
      { finalScore: 2, maxScore: 10, cancelled: false },
      { finalScore: 5.9, maxScore: 10, cancelled: false },
      { finalScore: 10, maxScore: 10, cancelled: false },
      { finalScore: 8, maxScore: 10, cancelled: false },
      { finalScore: 9, maxScore: 10, cancelled: true },
      { finalScore: 0, maxScore: 0, cancelled: false },
    ])
    assert.deepEqual(bands.map((band) => band.studentCount), [2, 1, 1, 0, 2])
    assert.deepEqual(bands.map((band) => band.label), ['0–19%', '20–39%', '40–59%', '60–79%', '80–100%'])
  })
})
