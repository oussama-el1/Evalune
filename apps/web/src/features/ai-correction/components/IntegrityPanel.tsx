import { Panel } from '@evalune/ui'
import type { GradingIntegrityCasePreview } from '../grading-types'
import { LinkButton } from '@/components/LinkButton'

interface IntegrityPanelProps {
    examId : string
    cases: GradingIntegrityCasePreview[]
}

/**
 * Open integrity cases: decisions needed before publishing (US-38 blocks on them). Deciding happens in
 * Member 4's integrity report (US-37), which does not exist yet, and there is no teacher integrity index
 * (decision E20), so there is no link here.
 * TODO(Member 4, US-37): add a "Decide" link to the student's integrity report once its route exists.
 */
export function IntegrityPanel({ examId , cases }: IntegrityPanelProps) {
    return (
        <Panel title="Integrity" sub="Decisions needed before publishing">
            {cases.length > 0 ? (
                <ul className="grading-integrity-list">
                    {cases.map((integrityCase) => (
                        <li key={integrityCase.id} className="grading-integrity-list__item">
                            <p className="grading-integrity-list__student">
                                <strong>{integrityCase.studentName}</strong>
                                {integrityCase.label && (
                                    <span className="grading-integrity-list__event">{integrityCase.label}</span>
                                )}
                            </p>
                            <LinkButton size="sm" to={`/teacher/exams/${examId}/integrity/${integrityCase.attemptId}`}>
                                Decide
                            </LinkButton>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="grading-panel-message">No integrity decisions are pending.</p>
            )}
        </Panel>
    )
}
