import { Button, Panel } from '@evalune/ui'
import type { ResultsVisibility } from '@evalune/contracts'
import type { ResultsNotificationPreview } from '../results-types'
import { ResultsVisibilityNote } from './ResultsVisibilityNote'

interface ResultsNotificationPanelProps {
    preview: ResultsNotificationPreview
    canPublish: boolean
    visibility: ResultsVisibility
    published: boolean
    publishing: boolean
    onPublish: () => void
}

export function ResultsNotificationPanel({
    preview,
    canPublish,
    visibility,
    published,
    publishing,
    onPublish,
}: ResultsNotificationPanelProps) {
    return (
        <Panel title="Notification preview">
            <div className="results-notification-preview">
                <p className="results-notification-preview__meta">
                    To: {preview.recipientCount} {preview.recipientCount === 1 ? 'student' : 'students'} · In Evalune
                </p>

                <p className="results-notification-preview__title">
                    {preview.title}
                </p>

                <p className="results-notification-preview__body">
                    {preview.body}
                </p>

                <p className="results-notification-preview__link">
                    View my result
                </p>
            </div>

            <ResultsVisibilityNote visibility={visibility} />

            <Button
                type="button"
                variant="primary"
                icon="send"
                className="results-notification-preview__publish"
                disabled={!canPublish || published || publishing}
                onClick={onPublish}
            >
                {published ? 'Published' : publishing ? 'Publishing...' : 'Publish results'}
            </Button>
        </Panel>
    )
}
