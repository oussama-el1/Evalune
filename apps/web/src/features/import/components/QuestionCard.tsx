import { useEffect, useState } from 'react'
import type { FileInfo } from '@evalune/contracts'
import { api } from '@/lib/api'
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

function QuestionImagePreview({ fileId }: { fileId: string }) {
    const [image, setImage] = useState<FileInfo | null>(null)

    useEffect(() => {
        let active = true
        setImage(null)

        void api<FileInfo>(`/files/${encodeURIComponent(fileId)}`)
            .then((file) => {
                if (active) {
                    setImage(file)
                }
            })
            .catch(() => {
                if (active) {
                    setImage(null)
                }
            })

        return () => {
            active = false
        }
    }, [fileId])

    if (!image) {
        return null
    }

    return (
        <img
            className="import-preview-card__image"
            src={image.url}
            alt="Question attachment"
        />
    )
}

export function QuestionCard({row, questionNumber, onEdit, onDelete}: QuestionCardProps) {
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

                <span
                    className={`import-preview-card__status import-preview-card__status--${normalizedStatus}`}
                >
                    {status === 'OK' ? '✓ OK' : '✕ Error'}
                </span>

                <span className="import-preview-card__type">
                    {TYPE_LABELS[data.type] ?? data.type}
                </span>

                <span className="import-preview-card__points">
                    {data.points ?? '—'} pt
                </span>

                <div className="import-preview-card__actions">
                    <button
                        type="button"
                        className="import-preview-card__edit"
                        onClick={onEdit}
                        title="Edit question"
                    >
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        >
                            <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" />
                            <path d="m15 5 4 4" />
                        </svg>
                    </button>

                    <button
                        type="button"
                        className="import-preview-card__delete"
                        onClick={onDelete}
                        title="Delete question"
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
            </div>

            <div className="import-preview-card__content">
                <p className="import-preview-card__text">
                    {data.text || 'Question text missing'}
                </p>

                {data.imageFileId && (
                    <QuestionImagePreview fileId={data.imageFileId} />
                )}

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
