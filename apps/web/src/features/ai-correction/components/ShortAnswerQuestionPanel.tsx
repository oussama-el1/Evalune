import { Panel } from '@evalune/ui'
import type { ShortAnswerReview } from '../grading-types'

interface ShortAnswerQuestionPanelProps {
    answer: ShortAnswerReview
}

export function ShortAnswerQuestionPanel({answer}: ShortAnswerQuestionPanelProps) {
    return (
        <Panel
            title={`Q${answer.questionNumber} · Short answer · ${answer.maxPoints} points`}
        >
            <p className="short-answer-review__question">
                {answer.questionText}
            </p>

            <details className="short-answer-review__reference">
                <summary>Reference answer</summary>
                <p>{answer.referenceAnswer}</p>
            </details>
        </Panel>
    )
}
