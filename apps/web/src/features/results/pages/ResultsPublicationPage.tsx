import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { ConfirmDialog, Notice } from '@evalune/ui'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { PublicationChecklist } from '../components/PublicationChecklist'
import { ResultsNotificationPanel } from '../components/ResultsNotificationPanel'
import { ResultsScoreDistribution } from '../components/ResultsScoreDistribution'
import { ResultsVisibilityPanel } from '../components/ResultsVisibilityPanel'
import { resultsExams, resultsPublicationByExamId} from '../results-mock-data'
import type { ResultsPublicationSummary } from '../results-types'
import '../styles/results.css'

export function ResultsPublicationPage() {
    const { examId } = useParams<{ examId: string }>()
    const initialPublication = examId ? resultsPublicationByExamId[examId] : undefined
    const [publication, setPublication] = useState<ResultsPublicationSummary | undefined>(() => {
        if (!initialPublication) {
            return undefined
        }

        return {
            ...initialPublication,
            checks: initialPublication.checks.map((check) => ({ ...check })),
            scoreDistribution: initialPublication.scoreDistribution.map((band) => ({ ...band })),
            notification: { ...initialPublication.notification },
        }
    })
    const [confirmationOpen, setConfirmationOpen] = useState(false)

    const exam = resultsExams.find((resultExam) => {
        return resultExam.id === examId
    })

    if (!exam || !publication) {
        return <Navigate to="/teacher/results" replace />
    }

    const ready = publication.checks.every((check) => {
        return check.complete
    })
    const displayedExam = publication.published
        ? { ...exam, status: 'results_published' as const }
        : exam

    function publishResults() {
        setPublication((currentPublication) => {
            if (!currentPublication) {
                return currentPublication
            }

            return {
                ...currentPublication,
                published: true,
                publishedAt: new Date().toISOString(),
            }
        })
    }

    return (
        <>
            <ExamHeader
                exam={displayedExam}
                active="results"
            />

            {publication.published && (
                <div className="results-publication__notice">
                    <Notice
                        tone="success"
                        title="Results published"
                    >
                        {publication.notifyStudents
                            ? `${publication.notification.recipientCount} students were notified. `
                            : 'Student notifications were not sent. '}
                        Status: Results published.
                    </Notice>
                </div>
            )}

            <div className="results-publication-layout">
                <div className="results-publication-layout__main">
                    <PublicationChecklist checks={publication.checks} />

                    <ResultsScoreDistribution
                        bands={publication.scoreDistribution}
                    />

                    <ResultsVisibilityPanel
                        visibility={publication.visibility}
                        notifyStudents={publication.notifyStudents}
                        disabled={publication.published}
                        onVisibilityChange={(visibility) => {
                            setPublication((currentPublication) => {
                                return currentPublication
                                    ? { ...currentPublication, visibility }
                                    : currentPublication
                            })
                        }}
                        onNotifyStudentsChange={(notifyStudents) => {
                            setPublication((currentPublication) => {
                                return currentPublication
                                    ? { ...currentPublication, notifyStudents }
                                    : currentPublication
                            })
                        }}
                    />
                </div>

                <aside className="results-publication-layout__sidebar">
                    <ResultsNotificationPanel
                        examTitle={exam.title}
                        preview={publication.notification}
                        visibility={publication.visibility}
                        notifyStudents={publication.notifyStudents}
                        ready={ready}
                        published={publication.published}
                        onPublish={() => {
                            setConfirmationOpen(true)
                        }}
                    />
                </aside>
            </div>

            <ConfirmDialog
                open={confirmationOpen}
                onClose={() => {
                    setConfirmationOpen(false)
                }}
                onConfirm={publishResults}
                title={`Publish results for ${publication.notification.recipientCount} students?`}
                body={
                    publication.notifyStudents
                        ? 'Students see results immediately. Changes after publishing are logged and students are notified again.'
                        : 'Students see results immediately. Notifications are currently turned off.'
                }
                confirmLabel="Publish results"
            />
        </>
    )
}
