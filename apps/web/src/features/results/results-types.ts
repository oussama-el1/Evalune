import type { ExamStatus, ExamType } from '@evalune/contracts'

export interface ResultsExamSummary {
    id: string
    title: string
    status: ExamStatus
    type: ExamType
    scheduledDate: string
    submittedCount: number
    studentCount: number
}
