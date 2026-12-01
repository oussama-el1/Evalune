import type {
    ResultsExamSummary,
    ResultsPublicationSummary,
} from './results-types'

export const resultsExams: ResultsExamSummary[] = [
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
    },
    {
        id: 'ecology-final',
        title: 'Ecology — Final Assessment',
        status: 'results_published',
        type: 'on_site',
        code: null,
        windowStartsAt: '2026-09-18T09:00:00.000Z',
        windowEndsAt: '2026-09-18T11:00:00.000Z',
        scheduledDate: 'Fri 18 Sep 2026',
        submittedCount: 42,
        studentCount: 42,
    },
]

export const resultsPublicationByExamId: Record<
    string,
    ResultsPublicationSummary
> = {
    'genetics-quiz-3': {
        examId: 'genetics-quiz-3',
        published: false,
        publishedAt: null,
        visibility: 'score_and_corrections',
        notifyStudents: true,
        checks: [
            {
                id: 'submissions-graded',
                label: 'All submissions graded',
                complete: true,
                targetUrl: '/teacher/exams/genetics-quiz-3/grading',
            },
            {
                id: 'short-answers-reviewed',
                label: 'Short answers reviewed (2/2)',
                complete: true,
                targetUrl: '/teacher/exams/genetics-quiz-3/grading/short',
            },
            {
                id: 'integrity-decisions',
                label: 'Integrity decisions recorded (0/0)',
                complete: true,
                targetUrl: null,
            },
            {
                id: 'answer-key-confirmed',
                label: 'Answer key confirmed',
                complete: true,
                targetUrl: '/teacher/exams/genetics-quiz-3/grading/qcm',
            },
        ],
        scoreDistribution: [
            { label: '0–4', studentCount: 2 },
            { label: '5–8', studentCount: 4 },
            { label: '9–12', studentCount: 11 },
            { label: '13–16', studentCount: 24 },
            { label: '17–20', studentCount: 18 },
        ],
        notification: {
            recipientCount: 59,
            teacherName: 'Dr. Amara Okafor',
            studentExampleName: 'Léa',
        },
    },
    'microbio-entry': {
        examId: 'microbio-entry',
        published: false,
        publishedAt: null,
        visibility: 'score_only',
        notifyStudents: true,
        checks: [
            {
                id: 'submissions-graded',
                label: 'All submissions graded',
                complete: false,
                targetUrl: '/teacher/exams/microbio-entry/grading',
            },
            {
                id: 'short-answers-reviewed',
                label: 'Short answers reviewed (18/20)',
                complete: false,
                targetUrl: '/teacher/exams/microbio-entry/grading/short',
            },
            {
                id: 'integrity-decisions',
                label: 'Integrity decisions recorded (0/1)',
                complete: false,
                targetUrl: '/teacher/exams/microbio-entry/integrity/case-nadia',
            },
            {
                id: 'answer-key-confirmed',
                label: 'Answer key confirmed',
                complete: true,
                targetUrl: '/teacher/exams/microbio-entry/grading/qcm',
            },
        ],
        scoreDistribution: [
            { label: '0–4', studentCount: 8 },
            { label: '5–8', studentCount: 20 },
            { label: '9–12', studentCount: 35 },
            { label: '13–16', studentCount: 31 },
            { label: '17–20', studentCount: 14 },
        ],
        notification: {
            recipientCount: 108,
            teacherName: 'Dr. Amara Okafor',
            studentExampleName: 'Youssef',
        },
    },
    'ecology-final': {
        examId: 'ecology-final',
        published: true,
        publishedAt: '2026-09-18T14:02:00.000Z',
        visibility: 'score_and_corrections',
        notifyStudents: true,
        checks: [
            {
                id: 'submissions-graded',
                label: 'All submissions graded',
                complete: true,
                targetUrl: null,
            },
            {
                id: 'short-answers-reviewed',
                label: 'Short answers reviewed (12/12)',
                complete: true,
                targetUrl: null,
            },
            {
                id: 'integrity-decisions',
                label: 'Integrity decisions recorded (1/1)',
                complete: true,
                targetUrl: null,
            },
            {
                id: 'answer-key-confirmed',
                label: 'Answer key confirmed',
                complete: true,
                targetUrl: null,
            },
        ],
        scoreDistribution: [
            { label: '0–4', studentCount: 1 },
            { label: '5–8', studentCount: 3 },
            { label: '9–12', studentCount: 8 },
            { label: '13–16', studentCount: 17 },
            { label: '17–20', studentCount: 13 },
        ],
        notification: {
            recipientCount: 42,
            teacherName: 'Dr. Amara Okafor',
            studentExampleName: 'Amina',
        },
    },
}
