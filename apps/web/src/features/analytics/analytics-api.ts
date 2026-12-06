import type { AnalyticsExamSummary, AnalyticsIndexFilters, ExamAnalyticsFilters, ExamAnalyticsResponse } from '@evalune/contracts'
import { api } from '@/lib/api'

/** Only the filters that are set, as a query string ("" when none). */
export function filterQuery(filters: ExamAnalyticsFilters & { organizationId?: string }): string {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(filters)) {
        if (typeof value === 'string' && value.trim() !== '') params.set(key, value.trim())
    }
    const query = params.toString()
    return query ? `?${query}` : ''
}

export function getAnalyticsExams(organizationId: string, filters: AnalyticsIndexFilters = {}): Promise<AnalyticsExamSummary[]> {
    return api<AnalyticsExamSummary[]>(`/analytics/exams${filterQuery({ ...filters, organizationId })}`)
}

export function getExamAnalytics(examId: string, filters: ExamAnalyticsFilters = {}): Promise<ExamAnalyticsResponse> {
    return api<ExamAnalyticsResponse>(`/exams/${encodeURIComponent(examId)}/analytics${filterQuery(filters)}`)
}
