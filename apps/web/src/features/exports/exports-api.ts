import type { CreateExportRequest, ExportJobResponse } from '@evalune/contracts'
import { api } from '@/lib/api'

/** Queues an export (202). The same export still waiting is returned instead of a second one. */
export function createExport(examId: string, body: CreateExportRequest): Promise<ExportJobResponse> {
    return api<ExportJobResponse>(`/exams/${encodeURIComponent(examId)}/exports`, { method: 'POST', body })
}

/** Progress, failure or a fresh download link (valid 10 to 20 minutes). */
export function getExport(exportId: string): Promise<ExportJobResponse> {
    return api<ExportJobResponse>(`/exports/${encodeURIComponent(exportId)}`)
}
