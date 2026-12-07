import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { ConfirmDialog, Notice } from '@evalune/ui'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { ApiError } from '@/lib/api'
import { useFitToWindow } from '@/lib/useFitToWindow'
import { PublicationChecklist } from '../components/PublicationChecklist'
import { ResultsNotificationPanel } from '../components/ResultsNotificationPanel'
import { ResultsScoreDistribution } from '../components/ResultsScoreDistribution'
import { getResultsPublication, publishResults } from '../results-api'
import type { PublishResultsResponse, ResultsPublicationResponse } from '../results-types'
import '../styles/results.css'

function publishErrorMessage(cause: unknown): string {
    if (!(cause instanceof ApiError)) return 'Could not publish the results. Try again.'
    if (cause.status === 409) return `${cause.message} The checklist has been refreshed.`
    return cause.message || 'Could not publish the results. Try again.'
}

/** On wide screens the two columns fit the window; a column scrolls on its own only when it cannot fit. */
function ResultsLayout({ children }: { children: ReactNode }) {
    const layout = useFitToWindow<HTMLDivElement>({ minHeight: 380 })
    return <div ref={layout} className="results-publication-layout">{children}</div>
}

/** TeacherResultsPublication and TeacherResultsPublicationBlocked: the blocked look comes from the checklist. */
export function ResultsPublicationPage() {
    const { examId = '' } = useParams<{ examId: string }>()
    const [publication, setPublication] = useState<ResultsPublicationResponse | null>(null)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [confirmationOpen, setConfirmationOpen] = useState(false)
    const [publishing, setPublishing] = useState(false)
    const [publishError, setPublishError] = useState<string | null>(null)
    const [outcome, setOutcome] = useState<PublishResultsResponse | null>(null)

    const load = useCallback(async () => {
        try {
            setPublication(await getResultsPublication(examId))
            setLoadError(null)
        } catch (cause) {
            setLoadError(cause instanceof ApiError && cause.status === 404
                ? 'This exam was not found.'
                : 'Could not load the results. Try refreshing the page.')
        }
    }, [examId])

    useEffect(() => {
        void load()
    }, [load])

    async function publish() {
        setPublishing(true)
        setPublishError(null)
        try {
            setOutcome(await publishResults(examId))
        } catch (cause) {
            setPublishError(publishErrorMessage(cause))
        } finally {
            setPublishing(false)
            await load()
        }
    }

    if (loadError) {
        return <p className="results-exam-list__message" role="alert">{loadError}</p>
    }
    if (!publication) {
        return <p className="results-exam-list__message">Loading results...</p>
    }

    const blockerCount = publication.checks.filter((check) => check.blocking && !check.complete).length
    const recipientCount = publication.notification.recipientCount

    return (
        <>
            <title>{`Results · ${publication.exam.title} · Evalune`}</title>
            <ExamHeader
                exam={publication.exam}
                active="results"
            />

            {publication.published && (
                <div className="results-publication__notice">
                    <Notice
                        tone="success"
                        title="Results published"
                    >
                        {outcome && !outcome.alreadyPublished
                            ? `${outcome.notifiedCount} ${outcome.notifiedCount === 1 ? 'student was' : 'students were'} notified. `
                            : ''}
                        {publication.publishedAt && `Published ${new Date(publication.publishedAt).toLocaleString('en-GB')}. `}
                        Results are frozen and can no longer change.
                    </Notice>
                </div>
            )}

            {!publication.published && blockerCount > 0 && (
                <div className="results-publication__notice">
                    <Notice
                        tone="warning"
                        title="Not ready to publish"
                    >
                        {blockerCount === 1 ? '1 item still blocks' : `${blockerCount} items still block`} publishing.
                        Students see nothing until you publish.
                    </Notice>
                </div>
            )}

            {publishError && (
                <div className="results-publication__notice">
                    <Notice
                        tone="error"
                        title="Results not published"
                    >
                        {publishError}
                    </Notice>
                </div>
            )}

            <ResultsLayout>
                <div className="results-publication-layout__main">
                    <PublicationChecklist checks={publication.checks} />

                    <ResultsScoreDistribution bands={publication.scoreDistribution} />
                </div>

                <aside className="results-publication-layout__sidebar">
                    <ResultsNotificationPanel
                        preview={publication.notification}
                        canPublish={publication.canPublish}
                        visibility={publication.visibility}
                        published={publication.published}
                        publishing={publishing}
                        onPublish={() => {
                            setConfirmationOpen(true)
                        }}
                    />
                </aside>
            </ResultsLayout>

            <ConfirmDialog
                open={confirmationOpen}
                onClose={() => {
                    setConfirmationOpen(false)
                }}
                onConfirm={publish}
                title={`Publish results for ${recipientCount} ${recipientCount === 1 ? 'student' : 'students'}?`}
                body="Students are notified and see their results at once. Published results are frozen: scores can no longer change."
                confirmLabel="Publish results"
            />
        </>
    )
}
