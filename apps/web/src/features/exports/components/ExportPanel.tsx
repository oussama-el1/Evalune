import { useEffect, useState } from 'react'
import { Button, Notice, Panel, Segmented, Spinner } from '@evalune/ui'
import type { AvailableExportFormat, ExamAnalyticsFilters } from '@evalune/contracts'
import { useExportJob } from '../useExportJob'

const FORMATS = [
    { value: 'pdf', label: 'PDF' },
    { value: 'csv', label: 'CSV' },
] as const satisfies readonly { value: AvailableExportFormat; label: string }[]

const DESCRIPTION: Record<AvailableExportFormat, string> = {
    pdf: 'Summary report: headline numbers, score distribution, hardest questions and each student\'s final score.',
    csv: 'Grade sheet: one row per student with name, email, each question\'s score and the final score. Opens in Excel.',
}

interface ExportPanelProps {
    examId: string
    /** The filters on screen: the file uses the same ones. */
    filters: ExamAnalyticsFilters
}

function formatSize(bytes: number | null): string {
    if (bytes === null) return ''
    return bytes < 1024 ? `${bytes} B` : `${Math.round(bytes / 1024)} KB`
}

/** Export states of the design: idle, preparing, ready (download), failed (retry), plus expired. */
export function ExportPanel({ examId, filters }: ExportPanelProps) {
    const [format, setFormat] = useState<AvailableExportFormat>('pdf')
    const { job, error, start, download, reset } = useExportJob(examId)
    const filterKey = JSON.stringify(filters)
    useEffect(reset, [filterKey, reset]) // new filters: the old file no longer matches the page

    const preparing = job?.status === 'queued' || job?.status === 'processing'

    return (
        <Panel title="Export">
            <Segmented
                options={FORMATS}
                value={format}
                label="Export format"
                onChange={(next) => {
                    setFormat(next)
                    reset()
                }}
            />
            <p className="analytics-export__description">{DESCRIPTION[format]}</p>
            <p className="analytics-export__description">Uses the filters on this page. The file is deleted after 24 hours.</p>

            <div className="analytics-export__state" aria-live="polite">
                {error && <Notice tone="error" title="Export not started">{error}</Notice>}

                {!job && (
                    <Button type="button" variant="primary" icon="download" className="analytics-export__button" onClick={() => void start(format, filters)}>
                        Export {format.toUpperCase()}
                    </Button>
                )}

                {preparing && (
                    <p className="analytics-export__preparing"><Spinner />Preparing {format.toUpperCase()}</p>
                )}

                {job?.status === 'ready' && !job.expired && (
                    <Notice tone="success" title="Ready">
                        <span className="analytics-export__filename" title={job.fileName ?? undefined}>{job.fileName}</span>
                        {job.sizeBytes !== null && <span className="analytics-export__size">{formatSize(job.sizeBytes)}</span>}
                        <Button type="button" size="sm" icon="download" className="analytics-export__download" onClick={() => void download()}>
                            Download
                        </Button>
                    </Notice>
                )}

                {job?.status === 'ready' && job.expired && (
                    <Notice
                        tone="warning"
                        title="Expired"
                        action={<Button type="button" size="sm" onClick={() => void start(format, filters)}>Export again</Button>}
                    >
                        Export files are deleted after 24 hours.
                    </Notice>
                )}

                {job?.status === 'failed' && (
                    <Notice
                        tone="error"
                        title="Export failed"
                        action={<Button type="button" size="sm" onClick={() => void start(format, filters)}>Retry</Button>}
                    >
                        {job.errorMessage}
                    </Notice>
                )}
            </div>
        </Panel>
    )
}
