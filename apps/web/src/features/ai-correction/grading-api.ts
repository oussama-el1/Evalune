import type {
    CorrectAnswerKeyRequest,
    GradingOverviewResponse,
    QcmSummaryResponse,
    RegradeQcmResponse,
} from '@evalune/contracts'
import { api } from '@/lib/api'
import type { GradingExamSummary } from './grading-types'

export function getGradingExams(): Promise<GradingExamSummary[]> {
    return api<GradingExamSummary[]>('/grading/exams')
}

export function getGradingOverview(examId: string): Promise<GradingOverviewResponse> {
    return api<GradingOverviewResponse>(`/exams/${examId}/grading`)
}

export function getQcmSummary(examId: string): Promise<QcmSummaryResponse> {
    return api<QcmSummaryResponse>(`/exams/${examId}/grading/qcm`)
}

/** Corrects one question's key and regrades its answers (501 until the key update ships, decision G4). */
export function correctAnswerKey(
    questionId: string,
    examId: string,
    correctOptionIds: string[],
    reason: string,
): Promise<RegradeQcmResponse> {
    const body: CorrectAnswerKeyRequest = { examId, correctOptionIds, reason }
    return api<RegradeQcmResponse>(`/questions/${questionId}/answer-key`, { method: 'PATCH', body })
}

export function regradeQcm(examId: string): Promise<RegradeQcmResponse> {
    return api<RegradeQcmResponse>(`/exams/${examId}/grading/qcm/regrade`, { method: 'POST' })
}
