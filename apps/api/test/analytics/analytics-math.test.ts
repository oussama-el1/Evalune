import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { discrimination, distribution, mean, median, passed, percentOf, timeSpentMinutes } from '../../src/modules/analytics/analytics-math'

describe('analytics math (G13)', () => {
  it('computes mean and median, null when empty', () => {
    assert.equal(mean([]), null)
    assert.equal(median([]), null)
    assert.equal(mean([1, 2, 6]), 3)
    assert.equal(median([5, 1, 3]), 3)
    assert.equal(median([4, 1, 3, 2]), 2.5)
  })

  it('passes at 50% of the maximum, never with a maximum of 0', () => {
    assert.equal(passed(10, 20), true)
    assert.equal(passed(9.99, 20), false)
    assert.equal(passed(3.5, 7), true)
    assert.equal(passed(0, 0), false)
    assert.equal(percentOf(5, 0), 0)
  })

  it('puts percentages in ten bands, 100% in the last one', () => {
    const bands = distribution([0, 9.9, 10, 55, 99.9, 100])
    assert.equal(bands.length, 10)
    assert.deepEqual(bands.map((band) => band.count), [2, 1, 0, 0, 0, 1, 0, 0, 0, 2])
    assert.equal(bands[0]!.label, '0–9%')
    assert.equal(bands[9]!.label, '90–100%')
  })

  it('compares the best and worst 27% for the discrimination index', () => {
    assert.equal(discrimination([{ examPercent: 90, correct: true }]), null, 'too few attempts')
    const rows = [90, 80, 70, 60, 50, 40, 30, 20, 10, 0].map((examPercent) => ({ examPercent, correct: examPercent >= 50 }))
    assert.equal(discrimination(rows), 1)
    const reversed = rows.map((row) => ({ ...row, correct: !row.correct }))
    assert.equal(discrimination(reversed), -1)
  })

  it('measures time spent only with both times in order', () => {
    const start = new Date('2026-10-01T10:00:00Z')
    assert.equal(timeSpentMinutes(start, new Date('2026-10-01T10:30:00Z')), 30)
    assert.equal(timeSpentMinutes(null, start), null)
    assert.equal(timeSpentMinutes(new Date('2026-10-01T11:00:00Z'), start), null)
  })
})
