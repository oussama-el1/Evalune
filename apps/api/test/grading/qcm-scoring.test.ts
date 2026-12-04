import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseFrozenQuestion, scoreChoice, type FrozenChoiceQuestion } from '../../src/modules/grading/qcm-scoring'

const options = ['a', 'b', 'c', 'd'].map((id) => ({ id, text: id.toUpperCase() }))
const single: FrozenChoiceQuestion = {
  type: 'qcm_single', text: 'Capital of Morocco?', options, correctOptionIds: ['a'], partialCredit: false, points: 2,
}
const multiple: FrozenChoiceQuestion = {
  type: 'qcm_multiple', text: 'Primes?', options, correctOptionIds: ['a', 'b', 'c'], partialCredit: false, points: 3,
}
const partial: FrozenChoiceQuestion = { ...multiple, partialCredit: true }

describe('scoreChoice', () => {
  it('gives a single-answer question full points only for the key option', () => {
    assert.equal(scoreChoice(single, ['a']), 2)
    assert.equal(scoreChoice(single, ['b']), 0)
    assert.equal(scoreChoice(single, ['a', 'b']), 0)
    assert.equal(scoreChoice(single, []), 0)
  })

  it('gives a multiple-answer question without partial credit all or nothing', () => {
    assert.equal(scoreChoice(multiple, ['c', 'b', 'a']), 3)
    assert.equal(scoreChoice(multiple, ['a', 'b']), 0)
    assert.equal(scoreChoice(multiple, ['a', 'b', 'c', 'd']), 0)
  })

  it('gives partial credit as right minus wrong over the key size, never below 0', () => {
    assert.equal(scoreChoice(partial, ['a', 'b', 'c']), 3)
    assert.equal(scoreChoice(partial, ['a', 'b']), 2)
    assert.equal(scoreChoice(partial, ['a']), 1)
    assert.equal(scoreChoice(partial, ['a', 'b', 'd']), 1)
    assert.equal(scoreChoice(partial, ['a', 'b', 'c', 'd']), 2)
    assert.equal(scoreChoice(partial, ['d']), 0)
    assert.equal(scoreChoice(partial, ['a', 'd']), 0)
    assert.equal(scoreChoice(partial, []), 0)
  })

  it('rounds partial credit to 2 decimals and ignores repeated ids', () => {
    const third = { ...partial, points: 1 }
    assert.equal(scoreChoice(third, ['a']), 0.33)
    assert.equal(scoreChoice(third, ['a', 'a', 'b']), 0.67)
  })
})

describe('parseFrozenQuestion', () => {
  it('reads the copy frozen at publish', () => {
    assert.deepEqual(parseFrozenQuestion({ ...single, referenceAnswer: null, gradingNotes: null }), single)
  })

  it('refuses a missing or malformed copy', () => {
    assert.equal(parseFrozenQuestion(null), null)
    assert.equal(parseFrozenQuestion([]), null)
    assert.equal(parseFrozenQuestion({ ...single, type: 'essay' }), null)
    assert.equal(parseFrozenQuestion({ ...single, points: '2' }), null)
  })
})
