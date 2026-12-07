import { Panel } from '@evalune/ui'
import type { GradingIntegrityCasePreview } from '../grading-types'
import { LinkButton } from '@/components/LinkButton'
import { attemptIntegrityReportPath, IntegrityEventChip } from '@/features/integrity-reports/integrity-review-ui'

interface IntegrityPanelProps {
    examId : string
    cases: GradingIntegrityCasePreview[]
}

/** Open integrity cases: each needs a decision in the student's integrity report before publishing. */
export function IntegrityPanel({ examId , cases }: IntegrityPanelProps) {
    return (
        <Panel title="Integrity" sub="Decisions needed before publishing"
            className="grading-integrity-panel" bodyClassName="grading-integrity-panel__body">
            {cases.length > 0 ? (
                <ul className="grading-integrity-list">
                    {cases.map((integrityCase) => (
                        <li key={integrityCase.id} className="grading-integrity-list__item">
                            <p className="grading-integrity-list__student">
                                <strong>{integrityCase.studentName}</strong>
                                {integrityCase.label && <IntegrityEventChip type={integrityCase.label} />}
                            </p>
                            <LinkButton size="sm" to={attemptIntegrityReportPath(examId, integrityCase.attemptId)}>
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
