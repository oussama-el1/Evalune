import { Button, Panel } from '@evalune/ui'
import type { ResultsNotificationPreview, ResultsPublicationSummary} from '../results-types'

interface ResultsNotificationPanelProps {
    examTitle: string
    preview: ResultsNotificationPreview
    visibility: ResultsPublicationSummary['visibility']
    notifyStudents: boolean
    ready: boolean
    published: boolean
    onPublish: () => void
}

export function ResultsNotificationPanel({
    examTitle,
    preview,
    visibility,
    notifyStudents,
    ready,
    published,
    onPublish,
}: ResultsNotificationPanelProps) {
    return (
        <Panel title="Notification preview">
            <div className="results-notification-preview">
                <p className="results-notification-preview__meta">
                    {notifyStudents
                        ? `To: ${preview.recipientCount} students · From: Evalune`
                        : 'Student notifications are turned off.'}
                </p>

                <p className="results-notification-preview__title">
                    Results published: {examTitle}
                </p>

                <p className="results-notification-preview__body">
                    Hello {preview.studentExampleName}, {' '}
                    {preview.teacherName} has published results for {examTitle}. {' '}
                    {visibility === 'score_and_corrections'
                        ? 'Your score and per-question corrections are available.'
                        : 'Your score is available.'}
                </p>

                <p className="results-notification-preview__link">
                    View my result
                </p>
            </div>

            <Button
                type="button"
                variant="primary"
                icon="send"
                className="results-notification-preview__publish"
                disabled={!ready || published}
                onClick={onPublish}
            >
                {published ? 'Published' : 'Publish results'}
            </Button>
        </Panel>
    )
}
