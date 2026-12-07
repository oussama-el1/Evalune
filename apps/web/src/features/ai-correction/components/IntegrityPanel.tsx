import { Panel } from '@evalune/ui'
import type { GradingIntegrityCasePreview } from '../grading-types'
import { LinkButton } from '@/components/LinkButton'
import { attemptIntegrityReportPath, IntegrityEventChip } from '@/features/integrity-reports/integrity-review-ui'

interface IntegrityPanelProps {
    examId : string
    cases: GradingIntegrityCasePreview[]
}

/** One student's open cases. A single decision on the report resolves all of them. */
interface StudentCases {
    attemptId: string
    studentName: string
    labels: string[]
    caseCount: number
}

/** Open integrity cases, one row per student: each student needs one decision in their report before publishing. */
export function IntegrityPanel({ examId , cases }: IntegrityPanelProps) {
    const students = groupByStudent(cases)
    return (
        <Panel title="Integrity" sub="Decisions needed before publishing"
            className="grading-integrity-panel" bodyClassName="grading-integrity-panel__body">
            {students.length > 0 ? (
                <ul className="grading-integrity-list">
                    {students.map((student) => (
                        <li key={student.attemptId} className="grading-integrity-list__item">
                            <p className="grading-integrity-list__student">
                                <strong>{student.studentName}</strong>
                                {student.labels.map((label) => <IntegrityEventChip key={label} type={label} />)}
                                {student.caseCount > 1 && (
                                    <span className="grading-integrity-list__count">{student.caseCount} cases</span>
                                )}
                            </p>
                            <LinkButton size="sm" to={attemptIntegrityReportPath(examId, student.attemptId)}
                                aria-label={`Decide for ${student.studentName}`}>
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

/** Keeps the order of each student's oldest case; each label is listed once. */
function groupByStudent(cases: GradingIntegrityCasePreview[]): StudentCases[] {
    const byAttempt = new Map<string, StudentCases>()
    for (const integrityCase of cases) {
        let student = byAttempt.get(integrityCase.attemptId)
        if (!student) {
            student = { attemptId: integrityCase.attemptId, studentName: integrityCase.studentName, labels: [], caseCount: 0 }
            byAttempt.set(integrityCase.attemptId, student)
        }
        student.caseCount += 1
        if (integrityCase.label && !student.labels.includes(integrityCase.label)) student.labels.push(integrityCase.label)
    }
    return [...byAttempt.values()]
}
