import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ExamAnalyticsResponse } from '@evalune/contracts'
import type { ScoredAttempt } from '../../src/modules/analytics/analytics-data'
import type { ExportData } from '../../src/modules/analytics/analytics.service'
import { CSV_BOM, csvCell, renderGradeSheetCsv } from '../../src/modules/analytics/export-csv'

describe('csvCell', () => {
  it('neutralises formulas (OWASP CSV injection)', () => {
    for (const start of ['=', '+', '-', '@', '\t', '\r']) {
      assert.ok(csvCell(`${start}SUM(A1)`).replace(/^"/, '').startsWith(`'${start}`), JSON.stringify(start))
    }
    assert.equal(csvCell('=HYPERLINK("http://x")'), `"'=HYPERLINK(""http://x"")"`)
    assert.equal(csvCell('Amina'), 'Amina')
  })

  it('quotes commas, quotes and line breaks, and leaves numbers alone', () => {
    assert.equal(csvCell('Okafor, Amara'), '"Okafor, Amara"')
    assert.equal(csvCell('say "hi"'), '"say ""hi"""')
    assert.equal(csvCell('two\nlines'), '"two\nlines"')
    assert.equal(csvCell(3.5), '3.5')
    assert.equal(csvCell(null), '')
  })
})

describe('renderGradeSheetCsv', () => {
  const attempt = (over: Partial<ScoredAttempt>): ScoredAttempt => ({
    attemptId: 'a', studentId: 's', flagged: false,
    startedAt: new Date('2026-10-01T10:00:00Z'), submittedAt: new Date('2026-10-01T10:30:00Z'), timeSpentMinutes: 30,
    questionIds: ['q1', 'q2'], scores: new Map([['q1', 1], ['q2', 1.5]]), answered: new Set(['q1', 'q2']),
    totalScore: 2.5, maxScore: 3, penaltyPoints: 0, finalScore: 2.5, cancelled: false, percent: 83.333, alerts: 0,
    ...over,
  })
  const data = {
    analytics: {
      questions: [
        { questionId: 'q1', number: 1, points: 1 },
        { questionId: 'q2', number: 2, points: 2 },
      ],
    } as unknown as ExamAnalyticsResponse,
    students: [
      { attempt: attempt({}), name: 'Élodie Benali', email: 'elodie@example.com', passed: true },
      { attempt: attempt({ attemptId: 'b', questionIds: ['q1'], cancelled: true, finalScore: 0, percent: 0 }), name: '=cmd|calc', email: '+1@example.com', passed: false },
    ],
    generatedAt: new Date(),
  } satisfies ExportData

  it('starts with a UTF-8 BOM and keeps accents', () => {
    const bytes = renderGradeSheetCsv(data)
    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf])
    const text = bytes.toString('utf8')
    assert.ok(text.startsWith(CSV_BOM))
    assert.ok(text.includes('Élodie Benali'))
  })

  it('writes one row per student, one column per question', () => {
    const lines = renderGradeSheetCsv(data).toString('utf8').slice(1).trimEnd().split('\r\n')
    assert.equal(lines.length, 3)
    assert.equal(lines[0], 'Student,Email,Status,Submitted at (UTC),Time spent (min),Q1 (1 pts),Q2 (2 pts),Total,Max,Penalty,Final score,Percent,Passed,Alerts')
    assert.equal(lines[1], 'Élodie Benali,elodie@example.com,Submitted,2026-10-01 10:30,30,1,1.5,2.5,3,0,2.5,83.3,Yes,0')
    // Not given q2 (question pool): empty cell. Formula-looking name and email are neutralised.
    assert.equal(lines[2], `'=cmd|calc,'+1@example.com,Cancelled,2026-10-01 10:30,30,1,,2.5,3,0,0,0,No,0`)
  })
})
