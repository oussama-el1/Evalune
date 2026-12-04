import { api } from '@/lib/api'
import type { GradingExamSummary } from './grading-types'

export function getGradingExams(): Promise<GradingExamSummary[]> {
    return api<GradingExamSummary[]>('/grading/exams')
}
