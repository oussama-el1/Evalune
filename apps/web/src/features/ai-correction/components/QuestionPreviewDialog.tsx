import { useState } from 'react'
import { Chip, Dialog } from '@evalune/ui'
import { optionLetter } from '../option-letter'
import type { LiveChoiceQuestionAnalysis } from '../grading-types'

/** The question as it was published: its text, its image when it has one, and its options with the key. */
export function QuestionPreviewDialog({ question, onClose }: {
    question: LiveChoiceQuestionAnalysis
    onClose: () => void
}) {
    const [imageFailed, setImageFailed] = useState(false)

    return (
        <Dialog
            open
            onClose={onClose}
            title={`Q${question.questionNumber}`}
            description={question.type === 'qcm_single' ? 'Single answer' : 'Multiple answers'}
            size="lg"
        >
            <div className="question-preview">
                <p className="question-preview__text">{question.questionText}</p>
                {question.imageUrl && !imageFailed && (
                    <img
                        className="question-preview__image"
                        src={question.imageUrl}
                        alt={`Image of Q${question.questionNumber}`}
                        onError={() => setImageFailed(true)}
                    />
                )}
                {question.imageUrl && imageFailed && (
                    <p className="question-preview__note">The image could not be loaded. Reload the page and try again.</p>
                )}
                <ol className="question-preview__options">
                    {question.answerDistribution.map((option, index) => (
                        <li key={option.optionId}>
                            <span className="question-preview__letter">{optionLetter(index)}</span>
                            <span className="question-preview__option">{option.optionText}</span>
                            {option.isAnswerKey && <Chip tone="success" icon="check">Key</Chip>}
                        </li>
                    ))}
                </ol>
            </div>
        </Dialog>
    )
}
