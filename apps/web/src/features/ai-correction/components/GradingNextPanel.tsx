import { Button, Panel } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'

interface GradingNextPanelProps {
    examId: string
    /** Every short answer reviewed and no integrity case open. */
    canPublish: boolean
}

export function GradingNextPanel({ examId, canPublish }: GradingNextPanelProps) {
    return (
        <Panel title="Next">
            <p className="grading-panel-message">
                Once every short answer and integrity case is decided, you can publish results.
            </p>

            <div className="grading-next-panel__action">
                {canPublish ? (
                    <LinkButton size="sm" icon="results" to={`/teacher/exams/${examId}/results`}>
                        Go to results publication
                    </LinkButton>
                ) : (
                    <Button type="button" size="sm" icon="results" disabled>
                        Go to results publication
                    </Button>
                )}
            </div>
        </Panel>
    )
}
