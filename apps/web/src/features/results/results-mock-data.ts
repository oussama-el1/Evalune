import type { ResultsExamSummary } from './results-types'

export const resultsExams: ResultsExamSummary[] = [
    {
        id: 'genetics-quiz-3',
        title: 'Genetics Quiz 3: Linkage',
        status: 'in_review',
        type: 'remote',
        scheduledDate: 'Mon 28 Sep 2026',
        submittedCount: 59,
        studentCount: 61,
    },
    {
        id: 'microbio-entry',
        title: 'Microbiology Entry Assessment',
        status: 'closed',
        type: 'remote',
        scheduledDate: 'Wed 23 Sep 2026',
        submittedCount: 108,
        studentCount: 112,
    },
    {
        id: 'ecology-final',
        title: 'Ecology — Final Assessment',
        status: 'results_published',
        type: 'on_site',
        scheduledDate: 'Fri 18 Sep 2026',
        submittedCount: 42,
        studentCount: 42,
    },
]
