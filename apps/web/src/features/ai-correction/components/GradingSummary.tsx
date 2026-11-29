import type { GradingOverviewSummary } from '../grading-types'
import { Icon } from '@evalune/ui'

interface GradingSummaryProps {
    summary: GradingOverviewSummary
    submittedCount: number
    studentCount: number
}

export function GradingSummary({summary, submittedCount, studentCount}: GradingSummaryProps) {
    return (
        <dl
            className="grading-summary"
            aria-label="Grading summary"
        >
            <div className="grading-summary__item">
                <dt className="grading-summary__label">
                    <Icon name="check" size={14} />
                    Submitted
                </dt>

                <dd className="grading-summary__value">
                    {submittedCount}/{studentCount}
                </dd>
            </div>

            <div className="grading-summary__item">
                <dt className="grading-summary__label">
                    <Icon name="grid" size={14} />
                    Auto-graded
                </dt>

                <dd className="grading-summary__value">
                    {summary.autoGradedQuestionCount} of{' '}
                    {summary.totalQuestionCount} questions
                </dd>
            </div>

            <div className="grading-summary__item">
                <dt className="grading-summary__label">
                    <Icon name="grading" size={14} />
                    Short answers to review
                </dt>

                <dd className="grading-summary__value">
                    {summary.totalShortAnswerCount}
                </dd>
            </div>

            <div className="grading-summary__item">
                <dt className="grading-summary__label">
                    <Icon name="shield" size={14} />
                    Integrity cases
                </dt>

                <dd className="grading-summary__value">
                    {summary.integrityCaseCount}
                </dd>
            </div>
        </dl>
    )
}