import { useState } from 'react'
import { Button, Notice, Segmented } from '@evalune/ui'
import { QuestionCard } from './QuestionCard'
import type { ParsedImportRow } from '../types/import-types'

type ImportPreviewFilter = 'all' | 'OK' | 'Error'

interface ImportPreviewStepProps {
    rows: ParsedImportRow[]
    onEdit: (index: number) => void
    onDelete: (rowId: string) => void
    onAdd: () => void
    onSave: () => void | Promise<void>
    saveStatus: 'idle' | 'saving' | 'success' | 'error'
    saveMessage: string | null
}

const FILTER_OPTIONS = [
    { value: 'all', label: 'All' },
    { value: 'OK', label: 'OK' },
    { value: 'Error', label: 'Error' },
] as const

export function ImportPreviewStep({
    rows,
    onEdit,
    onDelete,
    onAdd,
    onSave,
    saveStatus,
    saveMessage,
}: ImportPreviewStepProps) {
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
                <Segmented
                    options={FILTER_OPTIONS}
                    value={activeFilter}
                    label="Question status"
                    onChange={setActiveFilter}
                />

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

                <Button
                    type="button"
                    size="sm"
                    icon="plus"
                    className="import-preview-add-control"
                    onClick={onAdd}
                >
                    Add question
                </Button>
            </div>

            <div className="import-preview-questions">
                {visibleRows.length === 0 ? (
                    <p className="import-preview-empty">
                        {getEmptyMessage()}
                    </p>
                ) : (
                    visibleRows.map(({ row, index }) => (
                        <QuestionCard
                            key={row.id}
                            row={row}
                            questionNumber={index + 1}
                            onEdit={() => onEdit(index)}
                            onDelete={() => onDelete(row.id)}
                        />
                    ))
                )}
            </div>

            {saveStatus === 'success' && saveMessage && (
                <Notice tone="success" title="Questions saved">
                    {saveMessage}
                </Notice>
            )}

            {saveStatus === 'error' && saveMessage && (
                <Notice tone="error" title="Questions could not be saved">
                    {saveMessage}
                </Notice>
            )}

            <footer className="import-preview-footer">
                <p>
                    {errorCount > 0
                        ? `Fix ${errorCount} ${errorCount === 1 ? 'error' : 'errors'} before saving.`
                        : 'All questions are ready to save.'}
                </p>

                <Button
                    type="button"
                    variant="primary"
                    iconRight="chevronR"
                    className="import-preview-save-control"
                    loading={saveStatus === 'saving'}
                    onClick={() => {
                        void onSave()
                    }}
                    disabled={
                        errorCount > 0 ||
                        rows.length === 0 ||
                        saveStatus === 'saving' ||
                        saveStatus === 'success'
                    }
                >
                    {saveStatus === 'saving' ? 'Saving questions' : 'Save questions'}
                </Button>
            </footer>
        </section>
    )
}
