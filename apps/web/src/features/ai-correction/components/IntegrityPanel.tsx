import { Panel } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import type { GradingIntegrityCasePreview } from '../grading-types'

interface IntegrityPanelProps {
    examId: string
    cases: GradingIntegrityCasePreview[]
}

export function IntegrityPanel({examId, cases}: IntegrityPanelProps) {
    return (
        <Panel
            title="Integrity"
            sub="Decisions needed before publishing"
        >
            {cases.length > 0 ? (
                <ul className="grading-integrity-list">
                    {cases.map((integrityCase) => (
                        <li
                            key={integrityCase.id}
                            className="grading-integrity-list__item"
                        >
                            <p className="grading-integrity-list__student">
                                <strong>{integrityCase.studentName}</strong>
                                <span className="grading-integrity-list__event">
                                    {integrityCase.eventType}
                                </span>
                            </p>

                            <LinkButton
                                size="sm"
                                to={`/teacher/exams/${examId}/integrity/${integrityCase.id}`}
                            >
                                Decide
                            </LinkButton>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="grading-panel-message">
                    No integrity decisions are pending.
                </p>
            )}
        </Panel>
    )
}
