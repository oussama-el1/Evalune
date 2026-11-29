import type { GradingExamSummary, GradingOverviewSummary } from './grading-types'

export const gradingExams: GradingExamSummary[] = [
    {
        id: 'cell-bio-midterm',
        title: 'Cell Biology — Midterm',
        status: 'open',
        type: 'remote',
        code: 'K7Q-4MP',
        windowStartsAt: '2026-10-01T09:00:00.000Z',
        windowEndsAt: '2026-10-01T17:00:00.000Z',
        scheduledDate: 'Thu 1 Oct 2026',
        submittedCount: 17,
        studentCount: 48,
        pendingReviewCount: 0,
    },
    {
        id: 'genetics-quiz-3',
        title: 'Genetics Quiz 3: Linkage',
        status: 'in_review',
        type: 'remote',
        code: 'M4C-1WX',
        windowStartsAt: '2026-09-28T08:00:00.000Z',
        windowEndsAt: '2026-09-28T20:00:00.000Z',
        scheduledDate: 'Mon 28 Sep 2026',
        submittedCount: 59,
        studentCount: 61,
        pendingReviewCount: 2,
    },
    {
        id: 'microbio-entry',
        title: 'Microbiology Entry Assessment',
        status: 'closed',
        type: 'remote',
        code: 'H8F-2QS',
        windowStartsAt: '2026-09-23T09:00:00.000Z',
        windowEndsAt: '2026-09-23T12:00:00.000Z',
        scheduledDate: 'Wed 23 Sep 2026',
        submittedCount: 108,
        studentCount: 112,
        pendingReviewCount: 0,
    },
]

export const gradingOverviewByExamId: Record<
    string,
    GradingOverviewSummary
> = {
    'cell-bio-midterm': {
        examId: 'cell-bio-midterm',
        autoGradedQuestionCount: 10,
        totalQuestionCount: 12,
        totalShortAnswerCount: 34,
        reviewedShortAnswerCount: 14,
        shortAnswerQuestionNumbers: [3, 8],
        similarAnswerCount: 2,
        aiSuggestionsAvailable: true,
        integrityCaseCount: 3,
        integrityCases: [
            {
                id: 'case-tomas',
                studentName: 'Tomás Rivera',
                eventType: 'FULLSCREEN_EXIT',
            },
            {
                id: 'case-arjun',
                studentName: 'Arjun Patel',
                eventType: 'SIMILAR_ANSWERS',
            },
        ],
        choiceQuestionIssue: {
            questionId: 'question-4',
            questionNumber: 4,
            message: 'Only 8% chose the keyed answer, while 81% chose option C.',
        },
    },
    'genetics-quiz-3': {
        examId: 'genetics-quiz-3',
        autoGradedQuestionCount: 8,
        totalQuestionCount: 10,
        totalShortAnswerCount: 2,
        reviewedShortAnswerCount: 2,
        shortAnswerQuestionNumbers: [3],
        similarAnswerCount: 0,
        aiSuggestionsAvailable: true,
        integrityCaseCount: 0,
        integrityCases: [],
        choiceQuestionIssue: null,
    },
    'microbio-entry': {
        examId: 'microbio-entry',
        autoGradedQuestionCount: 16,
        totalQuestionCount: 18,
        totalShortAnswerCount: 20,
        reviewedShortAnswerCount: 18,
        shortAnswerQuestionNumbers: [2, 7],
        similarAnswerCount: 1,
        aiSuggestionsAvailable: false,
        integrityCaseCount: 1,
        integrityCases: [
            {
                id: 'case-nadia',
                studentName: 'Nadia Mensah',
                eventType: 'FULLSCREEN_EXIT',
            },
        ],
        choiceQuestionIssue: null,
    },
}
