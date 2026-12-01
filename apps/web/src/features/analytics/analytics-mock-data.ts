import type {
    AnalyticsExamDetail,
    AnalyticsExamSummary,
} from './analytics-types'

const cellBiologyExam: AnalyticsExamSummary = {
    id: 'cell-bio-midterm',
    title: 'Cell Biology — Midterm',
    status: 'open',
    type: 'remote',
    code: 'K7Q-4MP',
    windowStartsAt: '2026-10-01T09:00:00.000Z',
    windowEndsAt: '2026-10-01T17:00:00.000Z',
    scheduledDate: 'Thu 1 Oct 2026',
    submittedCount: 48,
    studentCount: 48,
    averageScore: 14.2,
    maximumScore: 20,
    passRate: 86,
}

const geneticsExam: AnalyticsExamSummary = {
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
    averageScore: 14.2,
    maximumScore: 20,
    passRate: 86,
}

const biochemistryExam: AnalyticsExamSummary = {
    id: 'biochemistry-unit-2',
    title: 'Biochemistry Unit 2 Test',
    status: 'results_published',
    type: 'on_site',
    code: null,
    windowStartsAt: '2026-09-18T09:00:00.000Z',
    windowEndsAt: '2026-09-18T11:00:00.000Z',
    scheduledDate: 'Fri 18 Sep 2026',
    submittedCount: 44,
    studentCount: 44,
    averageScore: 15.4,
    maximumScore: 20,
    passRate: 90,
}

const microbiologyExam: AnalyticsExamSummary = {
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
    averageScore: 12.8,
    maximumScore: 20,
    passRate: 74,
}

export const analyticsExams: AnalyticsExamSummary[] = [
    geneticsExam,
    biochemistryExam,
    microbiologyExam,
]

export const analyticsExamById: Record<string, AnalyticsExamSummary> = {
    [cellBiologyExam.id]: cellBiologyExam,
    [geneticsExam.id]: geneticsExam,
    [biochemistryExam.id]: biochemistryExam,
    [microbiologyExam.id]: microbiologyExam,
}

function createAnalyticsDetail(
    exam: AnalyticsExamSummary,
): AnalyticsExamDetail {
    return {
        examId: exam.id,
        averageScore: exam.averageScore,
        maximumScore: exam.maximumScore,
        medianScore: 15,
        passRate: exam.passRate,
        passRateDelta: 4,
        averageTimeMinutes: 24,
        averageByQuiz: [
            {
                label: 'Quiz 1',
                examAverage: 12.1,
                departmentAverage: 12.8,
            },
            {
                label: 'Quiz 2',
                examAverage: 13.4,
                departmentAverage: 13,
            },
            {
                label: 'Quiz 3',
                examAverage: exam.averageScore,
                departmentAverage: 13.3,
            },
        ],
        hardestQuestions: [
            {
                questionNumber: 9,
                questionText: 'Recombination frequency',
                correctRate: 47,
                discrimination: 0.41,
            },
            {
                questionNumber: 6,
                questionText: 'Three-point cross',
                correctRate: 55,
                discrimination: 0.38,
            },
            {
                questionNumber: 2,
                questionText: 'Linked genes',
                correctRate: 64,
                discrimination: 0.22,
            },
        ],
    }
}

export const analyticsDetailByExamId: Record<
    string,
    AnalyticsExamDetail
> = Object.fromEntries(
    Object.values(analyticsExamById).map((exam) => [
        exam.id,
        createAnalyticsDetail(exam),
    ]),
)
