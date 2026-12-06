import type { PublishResultsResponse, ResultsExamSummary, ResultsPublicationResponse } from '@evalune/contracts'
import { api } from '@/lib/api'

export function getResultsExams(organizationId: string): Promise<ResultsExamSummary[]> {
    return api<ResultsExamSummary[]>(`/results/exams?organizationId=${encodeURIComponent(organizationId)}`)
}

export function getResultsPublication(examId: string): Promise<ResultsPublicationResponse> {
    return api<ResultsPublicationResponse>(`/exams/${examId}/results/publication`)
}

/** Publishes results and notifies students. Publishing again returns the first publication. */
export function publishResults(examId: string): Promise<PublishResultsResponse> {
    return api<PublishResultsResponse>(`/exams/${examId}/results/publish`, { method: 'POST' })
}
