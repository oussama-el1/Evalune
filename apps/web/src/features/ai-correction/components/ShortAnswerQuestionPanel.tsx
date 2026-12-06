import { Panel } from '@evalune/ui'
import type { ShortAnswerGradingResponse } from '../grading-types'

interface ShortAnswerQuestionPanelProps {
    question: ShortAnswerGradingResponse['question']
}

export function ShortAnswerQuestionPanel({ question }: ShortAnswerQuestionPanelProps) {
    return (
        <Panel title={`Q${question.number} · Short answer · ${question.points} ${question.points === 1 ? 'point' : 'points'}`}>
            <p className="short-answer-review__question">{question.text}</p>

            <details className="short-answer-review__reference">
                <summary>Reference answer</summary>
                <p>{question.referenceAnswer ?? 'No reference answer: grade this question by hand.'}</p>
                {question.gradingNotes && (
                    <p className="short-answer-review__notes">
                        <strong>Grading notes: </strong>{question.gradingNotes}
                    </p>
                )}
            </details>
        </Panel>
    )
}
