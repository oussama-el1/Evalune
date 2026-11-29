import { Button, Panel } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import type { GradingOverviewSummary } from '../grading-types'

interface GradingNextPanelProps {
    examId: string
    summary: GradingOverviewSummary
}

export function GradingNextPanel({
    examId,
    summary,
}: GradingNextPanelProps) {
    const canPublish =
        summary.reviewedShortAnswerCount === summary.totalShortAnswerCount &&
        summary.integrityCaseCount === 0

    return (
        <Panel title="Next">
            <p className="grading-panel-message">
                Once every short answer and integrity case is decided,
                you can publish results.
            </p>

            <div className="grading-next-panel__action">
                {canPublish ? (
                    <LinkButton
                        size="sm"
                        to={`/teacher/exams/${examId}/results`}
                    >
                        Go to results publication
                    </LinkButton>
                ) : (
                    <Button
                        type="button"
                        size="sm"
                        disabled
                    >
                        Go to results publication
                    </Button>
                )}
            </div>
        </Panel>
    )
}