import { useState } from 'react'
import {
    Button,
    Notice,
    Panel,
    Segmented,
    Spinner,
} from '@evalune/ui'
import type { AnalyticsExportFormat, AnalyticsExportStatus} from '../analytics-types'

interface AnalyticsExportPanelProps {
    examId: string
}

const EXPORT_FORMATS = [
    { value: 'PDF', label: 'PDF' },
    { value: 'CSV', label: 'CSV' },
] as const

export function AnalyticsExportPanel({examId}: AnalyticsExportPanelProps) {
    const [format, setFormat] = useState<AnalyticsExportFormat>('PDF')
    const [status, setStatus] = useState<AnalyticsExportStatus>('idle')

    function prepareExport(shouldFail = false) {
        setStatus('preparing')

        window.setTimeout(() => {
            setStatus(shouldFail ? 'failed' : 'ready')
        }, 1200)
    }

    const description = format === 'PDF'
        ? 'Summary report with charts.'
        : 'One row per student and question.'
    const fileName = `${examId}-results.${format.toLowerCase()}`

    return (
        <Panel title="Export">
            <Segmented
                options={EXPORT_FORMATS}
                value={format}
                label="Export format"
                onChange={(nextFormat) => {
                    setFormat(nextFormat)
                    setStatus('idle')
                }}
            />

            <p className="analytics-export__description">
                {description}
            </p>

            <div className="analytics-export__state">
                {status === 'idle' && (
                    <Button
                        type="button"
                        variant="primary"
                        icon="download"
                        className="analytics-export__button"
                        onClick={() => {
                            prepareExport()
                        }}
                    >
                        Export {format}
                    </Button>
                )}

                {status === 'preparing' && (
                    <p className="analytics-export__preparing">
                        <Spinner />
                        Preparing {format}
                    </p>
                )}

                {status === 'ready' && (
                    <Notice
                        tone="success"
                        title="Ready"
                        action={(
                            <Button
                                type="button"
                                size="sm"
                                icon="download"
                            >
                                Download
                            </Button>
                        )}
                    >
                        <span className="analytics-export__filename">
                            {fileName}
                        </span>
                        {' · 184 KB'}
                    </Notice>
                )}

                {status === 'failed' && (
                    <Notice
                        tone="error"
                        title="Export failed"
                        action={(
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => {
                                    prepareExport()
                                }}
                            >
                                Retry
                            </Button>
                        )}
                    >
                        The report service timed out. Your data is unchanged.
                    </Notice>
                )}
            </div>

            <button
                type="button"
                className="analytics-export__demo-failure"
                onClick={() => {
                    prepareExport(true)
                }}
            >
                Demo: failed export
            </button>
        </Panel>
    )
}
