import { useState, type SubmitEvent } from 'react'
import { validateImportedQuestion } from '../validation/import-validator'
import type { ImportedQuestion, ImportQuestionType } from '../types/import-types'
import { ImportQuestionImageField } from './ImportQuestionImageField'

interface EditorOption {
    text: string
    correct: boolean
}

interface QuestionEditorProps {
    mode: 'add' | 'edit'
    question: ImportedQuestion
    onSave: (question: ImportedQuestion) => void
    onCancel: () => void
}

const TYPE_LABELS: Record<ImportQuestionType, string> = {
    qcm_single: 'Single choice',
    qcm_multiple: 'Multiple choice',
    short: 'Short answer',
}

function getQuestionType(type: string): ImportQuestionType {
    if (
        type === 'qcm_single' ||
        type === 'qcm_multiple' ||
        type === 'short'
    ) {
        return type
    }

    return 'qcm_single'
}

function getEditorOptions(question: ImportedQuestion): EditorOption[] {
    const options = question.options.length > 0
        ? question.options
        : ['', '']

    return options.map((text, index) => {
        const letter = String.fromCharCode(65 + index)

        return {
            text,
            correct: question.correctOptions.includes(letter),
        }
    })
}

export function QuestionEditor({mode, question, onSave, onCancel}: QuestionEditorProps) {
    const [type, setType] = useState<ImportQuestionType>(() => {
        return getQuestionType(question.type)
    })
    const [text, setText] = useState(question.text)
    const [options, setOptions] = useState<EditorOption[]>(() => {
        return getEditorOptions(question)
    })
    const [referenceAnswer, setReferenceAnswer] = useState(question.referenceAnswer)
    const [gradingNotes, setGradingNotes] = useState(question.gradingNotes ?? '')
    const [points, setPoints] = useState(question.points === null ? '' : String(question.points))
    const [difficulty, setDifficulty] = useState(
        question.difficulty === 'medium' || question.difficulty === 'hard'
            ? question.difficulty
            : 'easy',
    )
    const [partialCredit, setPartialCredit] = useState(question.partialCredit === true)
    const [tags, setTags] = useState(question.tags)
    const [imageFileId, setImageFileId] = useState(question.imageFileId ?? null)
    const [imageUploading, setImageUploading] = useState(false)
    const [issues, setIssues] = useState<string[]>([])

    function handleTypeChange(nextType: ImportQuestionType) {
        setType(nextType)
        setIssues([])

        if (nextType !== 'qcm_multiple') {
            setPartialCredit(false)
        }

        if (nextType === 'qcm_single') {
            setOptions((currentOptions) => {
                let correctOptionFound = false

                return currentOptions.map((option) => {
                    if (option.correct && !correctOptionFound) {
                        correctOptionFound = true
                        return option
                    }

                    return {
                        ...option,
                        correct: false,
                    }
                })
            })
        }
    }

    function handleOptionTextChange(index: number, value: string) {
        setOptions((currentOptions) => {
            return currentOptions.map((option, optionIndex) => {
                return optionIndex === index
                    ? { ...option, text: value }
                    : option
            })
        })
    }

    function handleCorrectOptionChange(index: number) {
        setOptions((currentOptions) => {
            return currentOptions.map((option, optionIndex) => {
                if (type === 'qcm_single') {
                    return {
                        ...option,
                        correct: optionIndex === index,
                    }
                }

                return optionIndex === index
                    ? { ...option, correct: !option.correct }
                    : option
            })
        })
    }

    function handleAddOption() {
        setOptions((currentOptions) => {
            return [
                ...currentOptions,
                { text: '', correct: false },
            ]
        })
    }

    function handleRemoveOption(index: number) {
        setOptions((currentOptions) => {
            return currentOptions.filter((_, optionIndex) => {
                return optionIndex !== index
            })
        })
    }

    function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault()

        if (imageUploading) {
            return
        }

        const rawPoints = points.trim()
        const parsedPoints = Number(rawPoints)
        const isShortAnswer = type === 'short'

        const updatedQuestion: ImportedQuestion = {
            type,
            text: text.trim(),
            options: isShortAnswer
                ? []
                : options.map((option) => option.text.trim()),
            correctOptions: isShortAnswer
                ? []
                : options
                    .map((option, index) => {
                        return option.correct
                            ? String.fromCharCode(65 + index)
                            : null
                    })
                    .filter((letter): letter is string => letter !== null),
            referenceAnswer: isShortAnswer
                ? referenceAnswer.trim()
                : '',
            gradingNotes: isShortAnswer
                ? gradingNotes.trim() || null
                : null,
            points:
                rawPoints !== '' && Number.isFinite(parsedPoints)
                    ? parsedPoints
                    : null,
            difficulty,
            partialCredit: type === 'qcm_multiple'
                ? partialCredit
                : false,
            tags: tags.trim(),
            imageFileId,
        }

        const validationIssues = validateImportedQuestion(updatedQuestion)

        if (validationIssues.length > 0) {
            setIssues(validationIssues)
            return
        }

        onSave(updatedQuestion)
    }

    const nextOptionLetter = String.fromCharCode(65 + options.length)

    return (
        <aside
            className="import-preview-editor"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                    onCancel()
                }
            }}
        >
            <div className="import-preview-editor__panel">
                <header className="import-preview-editor__header">
                    <div>
                        <h2>
                            {mode === 'add' ? 'Add question' : 'Edit question'}
                        </h2>
                        <p>{TYPE_LABELS[type]}</p>
                    </div>

                    <button
                        type="button"
                        className="import-preview-editor__close"
                        onClick={onCancel}
                    >
                        ×
                    </button>
                </header>

                <form
                    className="import-preview-editor__form"
                    onSubmit={handleSubmit}
                >
                    <div className="import-preview-editor__fields">
                        <div className="import-preview-editor__field">
                            <span className="import-preview-editor__label">
                                Type
                            </span>

                            <div className="import-preview-editor__types">
                                {(Object.keys(TYPE_LABELS) as ImportQuestionType[]).map(
                                    (questionType) => (
                                        <button
                                            type="button"
                                            className={
                                                type === questionType
                                                    ? 'active'
                                                    : ''
                                            }
                                            onClick={() => {
                                                handleTypeChange(questionType)
                                            }}
                                            key={questionType}
                                        >
                                            {TYPE_LABELS[questionType]}
                                        </button>
                                    ),
                                )}
                            </div>
                        </div>

                        <div className="import-preview-editor__field">
                            <label htmlFor="import-question-text">
                                Question text
                            </label>
                            <textarea
                                id="import-question-text"
                                rows={4}
                                value={text}
                                onChange={(event) => setText(event.target.value)}
                                placeholder="Enter your question..."
                                autoFocus
                            />
                        </div>

                        {type !== 'short' && (
                            <div className="import-preview-editor__field">
                                <span className="import-preview-editor__label">
                                    Options
                                    <span>
                                        {' '}· {type === 'qcm_multiple'
                                            ? 'mark every correct answer'
                                            : 'mark the correct answer'} · teacher only
                                    </span>
                                </span>

                                <div className="import-preview-editor__options">
                                    {options.map((option, index) => {
                                        const letter = String.fromCharCode(65 + index)

                                        return (
                                            <div
                                                className="import-preview-editor__option"
                                                key={index}
                                            >
                                                <button
                                                    type="button"
                                                    className={
                                                        option.correct
                                                            ? 'import-preview-editor__option-selector selected'
                                                            : 'import-preview-editor__option-selector'
                                                    }
                                                    onClick={() => {
                                                        handleCorrectOptionChange(index)
                                                    }}
                                                >
                                                    {option.correct ? '✓' : letter}
                                                </button>

                                                <input
                                                    type="text"
                                                    value={option.text}
                                                    onChange={(event) => {
                                                        handleOptionTextChange(
                                                            index,
                                                            event.target.value,
                                                        )
                                                    }}
                                                />

                                                <button
                                                    type="button"
                                                    className="import-preview-editor__remove-option"
                                                    onClick={() => {
                                                        handleRemoveOption(index)
                                                    }}
                                                >
                                                    <svg
                                                        viewBox="0 0 24 24"
                                                        fill="none"
                                                        stroke="currentColor"
                                                        strokeWidth="2"
                                                        strokeLinecap="round"
                                                        strokeLinejoin="round"
                                                    >
                                                        <path d="M3 6h18" />
                                                        <path d="M8 6V4h8v2" />
                                                        <path d="M19 6l-1 14H6L5 6" />
                                                        <path d="M10 11v5" />
                                                        <path d="M14 11v5" />
                                                    </svg>
                                                </button>
                                            </div>
                                        )
                                    })}
                                </div>

                                <button
                                    type="button"
                                    className="import-preview-editor__add-option"
                                    onClick={handleAddOption}
                                >
                                    + Add option {nextOptionLetter}
                                </button>
                            </div>
                        )}

                        {type === 'qcm_multiple' && (
                            <label className="import-preview-editor__checkbox">
                                <input
                                    type="checkbox"
                                    checked={partialCredit}
                                    onChange={(event) => {
                                        setPartialCredit(event.target.checked)
                                    }}
                                />
                                Allow partial credit
                            </label>
                        )}

                        {type === 'short' && (
                            <div className="import-preview-editor__short-fields">
                                <div className="import-preview-editor__field">
                                    <label htmlFor="import-reference-answer">
                                        Reference answer
                                    </label>
                                    <textarea
                                        id="import-reference-answer"
                                        rows={4}
                                        value={referenceAnswer}
                                        onChange={(event) => {
                                            setReferenceAnswer(event.target.value)
                                        }}
                                    />
                                    <p className="import-preview-editor__hint">
                                        Used by the teacher and by the scoring suggestion.
                                    </p>
                                </div>

                                <div className="import-preview-editor__field">
                                    <label htmlFor="import-grading-notes">
                                        Grading notes <span>Optional</span>
                                    </label>
                                    <textarea
                                        id="import-grading-notes"
                                        rows={3}
                                        value={gradingNotes}
                                        onChange={(event) => {
                                            setGradingNotes(event.target.value)
                                        }}
                                        placeholder="Add guidance for grading this answer."
                                    />
                                </div>
                            </div>
                        )}

                        <div className="import-preview-editor__metadata">
                            <div className="import-preview-editor__field">
                                <label htmlFor="import-question-points">
                                    Points
                                </label>
                                <input
                                    id="import-question-points"
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={points}
                                    onChange={(event) => {
                                        setPoints(event.target.value)
                                    }}
                                />
                            </div>

                            <div className="import-preview-editor__field">
                                <label htmlFor="import-question-difficulty">
                                    Difficulty
                                </label>
                                <select
                                    id="import-question-difficulty"
                                    value={difficulty}
                                    onChange={(event) => {
                                        setDifficulty(event.target.value)
                                    }}
                                >
                                    <option value="easy">Easy</option>
                                    <option value="medium">Medium</option>
                                    <option value="hard">Hard</option>
                                </select>
                            </div>

                            <div className="import-preview-editor__field">
                                <label htmlFor="import-question-tag">
                                    Tags
                                </label>
                                <input
                                    id="import-question-tag"
                                    type="text"
                                    value={tags}
                                    onChange={(event) => {
                                        setTags(event.target.value)
                                    }}
                                    placeholder="Organelles"
                                />
                            </div>
                        </div>

                        <ImportQuestionImageField
                            value={imageFileId}
                            onChange={setImageFileId}
                            onUploadingChange={setImageUploading}
                        />

                        {issues.length > 0 && (
                            <div className="import-preview-editor__errors">
                                <ul>
                                    {issues.map((issue) => (
                                        <li key={issue}>{issue}</li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>

                    <footer className="import-preview-editor__actions">
                        <button type="button" onClick={onCancel}>
                            Cancel
                        </button>
                        <button type="submit" disabled={imageUploading}>
                            {imageUploading
                                ? 'Uploading image...'
                                : mode === 'add'
                                    ? 'Add question'
                                    : 'Apply'}
                        </button>
                    </footer>
                </form>
            </div>
        </aside>
    )
}
