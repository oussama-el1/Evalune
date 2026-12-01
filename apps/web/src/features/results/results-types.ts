import type {
    ExamStatus,
    ExamType,
    ResultsVisibility,
} from '@evalune/contracts'

export interface ResultsExamSummary {
    id: string
    title: string
    status: ExamStatus
    type: ExamType
    code: string | null
    windowStartsAt: string | null
    windowEndsAt: string | null
    scheduledDate: string
    submittedCount: number
    studentCount: number
}

export interface PublicationCheck {
    id: string
    label: string
    complete: boolean
    targetUrl: string | null
}

export interface ResultsScoreBand {
    label: string
    studentCount: number
}

export interface ResultsNotificationPreview {
    recipientCount: number
    teacherName: string
    studentExampleName: string
}

export interface ResultsPublicationSummary {
    examId: string
    published: boolean
    publishedAt: string | null
    visibility: ResultsVisibility
    notifyStudents: boolean
    checks: PublicationCheck[]
    scoreDistribution: ResultsScoreBand[]
    notification: ResultsNotificationPreview
}
