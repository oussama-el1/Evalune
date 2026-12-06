import { useCallback, useEffect, useRef, useState } from 'react'
import type { AvailableExportFormat, ExamAnalyticsFilters, ExportJobResponse } from '@evalune/contracts'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { createExport, getExport } from './exports-api'

const POLL_MS = 2000

export interface ExportJobState {
    job: ExportJobResponse | null
    /** A request error (not a failed job: that is `job.status === 'failed'`). */
    error: string | null
    start: (format: AvailableExportFormat, filters: ExamAnalyticsFilters) => Promise<void>
    /** Asks for a fresh signed link and opens it. */
    download: () => Promise<void>
    reset: () => void
}

/**
 * Starts an export and polls it every 2 s until it is ready or failed. Only the person who asked is concerned,
 * so "ready" is a toast, not a stored notification (G13, N9).
 */
export function useExportJob(examId: string): ExportJobState {
    const toast = useToast()
    const [job, setJob] = useState<ExportJobResponse | null>(null)
    const [error, setError] = useState<string | null>(null)
    const timer = useRef<number | undefined>(undefined)

    const stop = () => window.clearTimeout(timer.current)
    useEffect(() => stop, [])

    const poll = useCallback((id: string) => {
        timer.current = window.setTimeout(async () => {
            try {
                const next = await getExport(id)
                setJob(next)
                if (next.status === 'ready') {
                    toast.show({ tone: 'success', title: `${next.format.toUpperCase()} export ready`, body: next.fileName ?? undefined })
                } else if (next.status !== 'failed') {
                    poll(id)
                }
            } catch {
                poll(id) // a dropped request: keep asking
            }
        }, POLL_MS)
    }, [toast])

    const start = useCallback(async (format: AvailableExportFormat, filters: ExamAnalyticsFilters) => {
        stop()
        setError(null)
        try {
            const created = await createExport(examId, { format, filters })
            setJob(created)
            if (created.status === 'queued' || created.status === 'processing') poll(created.id)
        } catch (cause) {
            setJob(null)
            setError(cause instanceof ApiError && cause.message ? cause.message : 'Could not start the export. Try again.')
        }
    }, [examId, poll])

    const download = useCallback(async () => {
        if (!job) return
        try {
            const fresh = await getExport(job.id)
            setJob(fresh)
            if (fresh.downloadUrl) window.location.assign(fresh.downloadUrl)
        } catch {
            setError('Could not get the download link. Try again.')
        }
    }, [job])

    const reset = useCallback(() => {
        stop()
        setJob(null)
        setError(null)
    }, [])

    return { job, error, start, download, reset }
}
