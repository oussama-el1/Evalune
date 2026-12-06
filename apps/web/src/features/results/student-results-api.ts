import type { StudentResultDetail, StudentResultSummary } from '@evalune/contracts'
import { api } from '@/lib/api'

/** Every exam I submitted: a score only once results are published (US-39). */
export function getStudentResults(): Promise<StudentResultSummary[]> {
    return api<StudentResultSummary[]>('/students/me/results')
}

/** The state only before publication; the published score and per-question correction after. */
export function getStudentResult(examId: string): Promise<StudentResultDetail> {
    return api<StudentResultDetail>(`/students/me/results/${examId}`)
}

/** A plain link: the browser downloads the PDF with the session cookie. */
export function studentReportUrl(examId: string): string {
    return `/api/v1/students/me/results/${examId}/report.pdf`
}
