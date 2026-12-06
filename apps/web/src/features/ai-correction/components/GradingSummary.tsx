import { Icon } from '@evalune/ui'

interface GradingSummaryProps {
    submittedCount: number
    studentCount: number
    autoGradedQuestionCount: number
    totalQuestionCount: number
    shortAnswerCount: number
    reviewedShortAnswerCount: number
    integrityCaseCount: number
}

/** The four numbers across the top of the grading overview (design TeacherGradingOverview). */
export function GradingSummary({
    submittedCount,
    studentCount,
    autoGradedQuestionCount,
    totalQuestionCount,
    shortAnswerCount,
    reviewedShortAnswerCount,
    integrityCaseCount,
}: GradingSummaryProps) {
    // Still to review, not the total: "15 to review" next to "15 of 15 reviewed" read as a contradiction.
    const toReview = Math.max(0, shortAnswerCount - reviewedShortAnswerCount)
    return (
        <dl className="grading-summary" aria-label="Grading summary">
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
                    {autoGradedQuestionCount} of {totalQuestionCount} questions
                </dd>
            </div>

            <div className="grading-summary__item">
                <dt className="grading-summary__label">
                    <Icon name="grading" size={14} />
                    Short answers to review
                </dt>
                <dd className="grading-summary__value">{toReview}</dd>
            </div>

            <div className="grading-summary__item">
                <dt className="grading-summary__label">
                    <Icon name="shield" size={14} />
                    Integrity cases
                </dt>
                <dd className="grading-summary__value">{integrityCaseCount}</dd>
            </div>
        </dl>
    )
}
