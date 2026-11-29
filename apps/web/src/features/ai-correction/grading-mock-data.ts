import type {
    ChoiceQuestionAnalysis,
    GradingExamSummary,
    GradingOverviewSummary,
    SimilarAnswerCase,
    ShortAnswerReview,
} from './grading-types'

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

export const shortAnswerReviewsByExamId: Record<
    string,
    ShortAnswerReview[]
> = {
    'cell-bio-midterm': [
        {
            id: 'answer-lea-q3',
            examId: 'cell-bio-midterm',
            questionNumber: 3,
            questionText:
                'Explain why the fluid mosaic model describes membranes as "fluid". Refer to lipid behaviour in your answer.',
            referenceAnswer:
                'Phospholipids move laterally within each layer, while cholesterol helps regulate membrane fluidity.',
            maxPoints: 4,
            studentName: 'Léa Moreau',
            studentAnswer:
                'The membrane is fluid because phospholipids can move sideways within each layer. Cholesterol stops it getting too rigid at low temperature and unsaturated tails have kinks that keep them apart.',
            reviewed: false,
            score: null,
            comment: '',
            suggestion: {
                score: 4,
                confidence: 91,
                explanation:
                    'Mentions lateral movement of phospholipids, cholesterol and unsaturated tails. The main ideas from the reference answer are present.',
            },
        },
        {
            id: 'answer-kwame-q3',
            examId: 'cell-bio-midterm',
            questionNumber: 3,
            questionText:
                'Explain why the fluid mosaic model describes membranes as "fluid". Refer to lipid behaviour in your answer.',
            referenceAnswer:
                'Phospholipids move laterally within each layer, while cholesterol helps regulate membrane fluidity.',
            maxPoints: 4,
            studentName: 'Kwame Mensah',
            studentAnswer:
                'Because it is made of liquid and the proteins float around in it.',
            reviewed: false,
            score: null,
            comment: '',
            suggestion: {
                score: 1,
                confidence: 74,
                explanation:
                    'Recognises movement in the membrane but does not explain lipid behaviour, which the question specifically requires.',
            },
        },
        {
            id: 'answer-ingrid-q3',
            examId: 'cell-bio-midterm',
            questionNumber: 3,
            questionText:
                'Explain why the fluid mosaic model describes membranes as "fluid". Refer to lipid behaviour in your answer.',
            referenceAnswer:
                'Phospholipids move laterally within each layer, while cholesterol helps regulate membrane fluidity.',
            maxPoints: 4,
            studentName: 'Ingrid Halvorsen',
            studentAnswer:
                'Lipids flip between the two layers constantly, which makes the membrane fluid.',
            reviewed: true,
            score: 1,
            comment: 'Lipids mainly move laterally within the same layer.',
            suggestion: {
                score: 1,
                confidence: 52,
                explanation:
                    'Describes transverse flip-flop, which is rare. Lateral diffusion is the key idea, so the answer is only partially correct.',
            },
        },
        {
            id: 'answer-amina-q3',
            examId: 'cell-bio-midterm',
            questionNumber: 3,
            questionText:
                'Explain why the fluid mosaic model describes membranes as "fluid". Refer to lipid behaviour in your answer.',
            referenceAnswer:
                'Phospholipids move laterally within each layer, while cholesterol helps regulate membrane fluidity.',
            maxPoints: 4,
            studentName: 'Amina Diallo',
            studentAnswer:
                'Phospholipids can move sideways, allowing the membrane to remain flexible.',
            reviewed: false,
            score: null,
            comment: '',
            suggestion: null,
        },
    ],
    'genetics-quiz-3': [
        {
            id: 'answer-samira-q3',
            examId: 'genetics-quiz-3',
            questionNumber: 3,
            questionText:
                'Explain how crossing over can create new combinations of alleles.',
            referenceAnswer:
                'Homologous chromosomes exchange corresponding DNA segments during meiosis, creating recombinant chromosomes.',
            maxPoints: 3,
            studentName: 'Samira Okafor',
            studentAnswer:
                'Homologous chromosomes swap DNA during meiosis, so gametes can receive combinations that were not present on either original chromosome.',
            reviewed: true,
            score: 3,
            comment: '',
            suggestion: {
                score: 3,
                confidence: 94,
                explanation:
                    'Correctly identifies DNA exchange between homologous chromosomes and connects it to new allele combinations.',
            },
        },
    ],
    'microbio-entry': [
        {
            id: 'answer-youssef-q2',
            examId: 'microbio-entry',
            questionNumber: 2,
            questionText:
                'Explain one structural difference between bacteria and viruses.',
            referenceAnswer:
                'Bacteria are cells with cellular structures, while viruses are non-cellular particles that require a host cell to reproduce.',
            maxPoints: 2,
            studentName: 'Youssef Amari',
            studentAnswer:
                'Bacteria are complete cells, but viruses are genetic material inside a protein coat and are not cells.',
            reviewed: false,
            score: null,
            comment: '',
            suggestion: null,
        },
    ],
}

export const similarAnswerCasesByExamId: Record<
    string,
    SimilarAnswerCase[]
> = {
    'cell-bio-midterm': [
        {
            id: 'similar-q3-arjun-tomas',
            examId: 'cell-bio-midterm',
            questionNumber: 3,
            similarityPercentage: 84,
            firstStudent: {
                studentId: 'student-arjun',
                studentName: 'Arjun Patel',
                submittedAt: '09:51',
                answerText:
                    'Phospholipids move sideways in the layer so the membrane is fluid; cholesterol stops it going rigid at low temperatures.',
            },
            secondStudent: {
                studentId: 'student-tomas',
                studentName: 'Tomás Rivera',
                submittedAt: '09:52',
                answerText:
                    'Phospholipids move sideways in each layer so the membrane is fluid, and cholesterol stops it becoming rigid when cold.',
            },
        },
        {
            id: 'similar-q8-lea-amina',
            examId: 'cell-bio-midterm',
            questionNumber: 8,
            similarityPercentage: 76,
            firstStudent: {
                studentId: 'student-lea',
                studentName: 'Léa Moreau',
                submittedAt: '10:04',
                answerText:
                    'ATP releases usable energy when its terminal phosphate bond is broken by hydrolysis.',
            },
            secondStudent: {
                studentId: 'student-amina',
                studentName: 'Amina Diallo',
                submittedAt: '10:06',
                answerText:
                    'Usable energy is released from ATP when hydrolysis removes the terminal phosphate group.',
            },
        },
    ],
    'genetics-quiz-3': [],
    'microbio-entry': [
        {
            id: 'similar-q2-youssef-nadia',
            examId: 'microbio-entry',
            questionNumber: 2,
            similarityPercentage: 81,
            firstStudent: {
                studentId: 'student-youssef',
                studentName: 'Youssef Amari',
                submittedAt: '11:12',
                answerText:
                    'Bacteria are complete cells, while viruses are genetic material surrounded by a protein coat.',
            },
            secondStudent: {
                studentId: 'student-nadia',
                studentName: 'Nadia Mensah',
                submittedAt: '11:14',
                answerText:
                    'Bacteria are cells, but viruses consist of genetic material contained inside a protein coat.',
            },
        },
    ],
}

export const choiceQuestionAnalysesByExamId: Record<
    string,
    ChoiceQuestionAnalysis[]
> = {
    'cell-bio-midterm': [
        {
            id: 'question-1',
            examId: 'cell-bio-midterm',
            questionNumber: 1,
            questionText: 'Which organelle produces most cellular ATP?',
            correctRate: 92,
            suggestedOptionId: null,
            answerDistribution: [],
        },
        {
            id: 'question-2',
            examId: 'cell-bio-midterm',
            questionNumber: 2,
            questionText: 'Which structure controls entry into the cell?',
            correctRate: 64,
            suggestedOptionId: null,
            answerDistribution: [],
        },
        {
            id: 'question-4',
            examId: 'cell-bio-midterm',
            questionNumber: 4,
            questionText:
                'During which phase of mitosis do sister chromatids separate?',
            correctRate: 8,
            suggestedOptionId: 'C',
            answerDistribution: [
                {
                    optionId: 'A',
                    optionText: 'Prophase',
                    chosenPercentage: 4,
                    isAnswerKey: false,
                },
                {
                    optionId: 'B',
                    optionText: 'Metaphase',
                    chosenPercentage: 8,
                    isAnswerKey: true,
                },
                {
                    optionId: 'C',
                    optionText: 'Anaphase',
                    chosenPercentage: 81,
                    isAnswerKey: false,
                },
                {
                    optionId: 'D',
                    optionText: 'Telophase',
                    chosenPercentage: 7,
                    isAnswerKey: false,
                },
            ],
        },
        {
            id: 'question-5',
            examId: 'cell-bio-midterm',
            questionNumber: 5,
            questionText: 'Where does protein synthesis occur?',
            correctRate: 71,
            suggestedOptionId: null,
            answerDistribution: [],
        },
        {
            id: 'question-6',
            examId: 'cell-bio-midterm',
            questionNumber: 6,
            questionText: 'What is the main function of lysosomes?',
            correctRate: 55,
            suggestedOptionId: null,
            answerDistribution: [],
        },
        {
            id: 'question-7',
            examId: 'cell-bio-midterm',
            questionNumber: 7,
            questionText: 'Which molecule stores genetic information?',
            correctRate: 84,
            suggestedOptionId: null,
            answerDistribution: [],
        },
        {
            id: 'question-9',
            examId: 'cell-bio-midterm',
            questionNumber: 9,
            questionText: 'Which process produces two identical cells?',
            correctRate: 47,
            suggestedOptionId: null,
            answerDistribution: [],
        },
        {
            id: 'question-10',
            examId: 'cell-bio-midterm',
            questionNumber: 10,
            questionText: 'Where are ribosomes assembled?',
            correctRate: 76,
            suggestedOptionId: null,
            answerDistribution: [],
        },
    ],
    'genetics-quiz-3': [],
    'microbio-entry': [],
}
