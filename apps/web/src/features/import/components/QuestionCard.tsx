import { Chip, IconButton } from '@evalune/ui'
import type { ParsedImportRow } from '../types/import-types'

interface QuestionCardProps {
    row: ParsedImportRow
    questionNumber: number
    onEdit: () => void
    onDelete: () => void
}

const TYPE_LABELS: Record<string, string> = {
    qcm_single: 'Single choice',
    qcm_multiple: 'Multiple choice',
    short: 'Short answer',
}

export function QuestionCard({
    row,
    questionNumber,
    onEdit,
    onDelete,
}: QuestionCardProps) {
    const { data, status, issues } = row
    const normalizedStatus = status.toLowerCase()
    const isQcm = data.type === 'qcm_single' || data.type === 'qcm_multiple'

    return (
        <article
            className={`import-preview-card import-preview-card--${normalizedStatus}`}
        >
            <div className="import-preview-card__header">
                <span className="import-preview-card__number">
                    {questionNumber}
                </span>

                <Chip
                    tone={status === 'OK' ? 'success' : 'error'}
                    icon={status === 'OK' ? 'check' : 'x'}
                >
                    {status}
                </Chip>

                <span className="import-preview-card__type">
                    {TYPE_LABELS[data.type] ?? data.type}
                </span>

                <span className="import-preview-card__points">
                    {data.points ?? '—'} pt
                </span>

                <div className="import-preview-card__controls">
                    <IconButton
                        icon="edit"
                        label="Edit question"
                        size="sm"
                        onClick={onEdit}
                    />

                    <IconButton
                        icon="trash"
                        label="Delete question"
                        tone="danger"
                        size="sm"
                        onClick={onDelete}
                    />
                </div>
            </div>

            <div className="import-preview-card__content">
                <p className="import-preview-card__text">
                    {data.text || 'Question text missing'}
                </p>

                {isQcm && (
                    <div className="import-preview-card__options">
                        {data.options.map((option, index) => {
                            const letter = String.fromCharCode(65 + index)
                            const isCorrect = data.correctOptions.includes(letter)

                            return (
                                <div
                                    className={
                                        isCorrect
                                            ? 'import-preview-card__option import-preview-card__option--correct'
                                            : 'import-preview-card__option'
                                    }
                                    key={index}
                                >
                                    <span className="import-preview-card__option-letter">
                                        {letter}
                                    </span>

                                    <span>
                                        {option} {isCorrect ? '✓' : ''}
                                    </span>
                                </div>
                            )
                        })}
                    </div>
                )}

                {data.type === 'short' && (
                    <p className="import-preview-card__reference">
                        Answer: {data.referenceAnswer || 'Not provided'}
                    </p>
                )}

                {issues.length > 0 && (
                    <div className="import-preview-card__issues">
                        <ul>
                            {issues.map((issue, index) => (
                                <li key={index}>
                                    {issue}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </article>
    )
}
