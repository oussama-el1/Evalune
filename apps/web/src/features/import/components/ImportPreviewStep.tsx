import { useState } from 'react'
import { QuestionCard } from './QuestionCard'
import type { ParsedImportRow } from '../types/import-types'

type ImportPreviewFilter = 'all' | 'OK' | 'Error'

interface ImportPreviewStepProps {
    rows: ParsedImportRow[]
    onEdit: (index: number) => void
    onDelete: (index: number) => void
    onAdd: () => void
    onSave: () => void
}

export function ImportPreviewStep({rows, onEdit, onDelete, onAdd, onSave}: ImportPreviewStepProps) {
    const [activeFilter, setActiveFilter] = useState<ImportPreviewFilter>('all')
    const okCount = rows.filter((row) => row.status === 'OK').length
    const errorCount = rows.filter((row) => row.status === 'Error').length
    const totalPoints = rows.reduce((total, row) => {
        return total + (row.data.points ?? 0)
    }, 0)

    const visibleRows = rows
        .map((row, index) => ({ row, index }))
        .filter((item) => 
            activeFilter === 'all' || item.row.status === activeFilter
        )

    function getEmptyMessage(): string {
        if (activeFilter === 'OK') {
            return 'No valid questions found.'
        }

        if (activeFilter === 'Error') {
            return 'No questions with errors found.'
        }

        return 'No imported questions found.'
    }

    return (
        <section className="import-preview-step">
            <div className="import-preview-toolbar">
                <div className="import-preview-filters">
                    <button
                        type="button"
                        className={activeFilter === 'all' ? 'active' : ''}
                        onClick={() => setActiveFilter('all')}
                    >
                        All
                    </button>

                    <button
                        type="button"
                        className={activeFilter === 'OK' ? 'active' : ''}
                        onClick={() => setActiveFilter('OK')}
                    >
                        OK
                    </button>

                    <button
                        type="button"
                        className={activeFilter === 'Error' ? 'active' : ''}
                        onClick={() => setActiveFilter('Error')}
                    >
                        Error
                    </button>
                </div>

                <div className="import-preview-summary">
                    <span className="import-preview-summary__ok">
                        {okCount} OK
                    </span>
                    <span>·</span>
                    <span className="import-preview-summary__error">
                        {errorCount} Error
                    </span>
                    <span>·</span>
                    <span>
                        {rows.length} {rows.length === 1 ? 'question' : 'questions'}
                    </span>
                    <span>·</span>
                    <span>
                        {totalPoints} {totalPoints === 1 ? 'point' : 'points'}
                    </span>
                </div>

                <button
                    type="button"
                    className="import-preview-add-button"
                    onClick={onAdd}
                >
                    <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <path d="M12 5v14" />
                        <path d="M5 12h14" />
                    </svg>

                    Add question
                </button>
            </div>

            <div className="import-preview-questions">
                {visibleRows.length === 0 ? (
                    <p className="import-preview-empty">
                        {getEmptyMessage()}
                    </p>
                ) : (
                    visibleRows.map(({ row, index }) => (
                        <QuestionCard
                            key={index}
                            row={row}
                            questionNumber={index + 1}
                            onEdit={() => onEdit(index)}
                            onDelete={() => onDelete(index)}
                        />
                    ))
                )}
            </div>

            <footer className="import-preview-footer">
                <p>
                    {errorCount > 0
                        ? `Fix ${errorCount} ${errorCount === 1 ? 'error' : 'errors'} before saving.`
                        : 'All questions are ready to save.'}
                </p>

                <button
                    type="button"
                    className="import-preview-save-button"
                    onClick={onSave}
                    disabled={errorCount > 0 || rows.length === 0}
                >
                    Save questions

                    <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <path d="m9 18 6-6-6-6" />
                    </svg>
                </button>
            </footer>
        </section>
    )
}
