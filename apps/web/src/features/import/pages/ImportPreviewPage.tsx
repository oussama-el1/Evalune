import { useState } from 'react'
import type { CreateQuestionRequest } from '@evalune/contracts'
import {
    Button,
    ConfirmDialog,
    Notice,
} from '@evalune/ui'
import { ImportPreviewStep } from '../components/ImportPreviewStep'
import { QuestionEditor } from '../components/QuestionEditor'
import {
    clearImportRows,
    loadImportRows,
    saveImportRows,
} from '../storage/import-storage'
import type {
    ImportedQuestion,
    ParsedImportRow,
} from '../types/import-types'
import { validateImportedQuestion } from '../validation/import-validator'
import { createImportRowId } from '../utils/create-import-row-id'
import { toQuestionCreatePayload } from '../mappers/to-question-create-payload'
import '../styles/import-preview.css'

type EditorState =
    | { mode: 'add'; question: ImportedQuestion }
    | { mode: 'edit'; index: number; question: ImportedQuestion }
    | null

function createEmptyQuestion(): ImportedQuestion {
    return {
        type: 'qcm_single',
        text: '',
        options: ['', ''],
        correctOptions: [],
        referenceAnswer: '',
        gradingNotes: null,
        points: 1,
        difficulty: 'easy',
        partialCredit: false,
        tags: '',
    }
}

export interface ImportPreviewPageProps {
    examId: string
    onBack: () => void
    onNext: () => void
    onSaveQuestions: (
        questions: CreateQuestionRequest[],
    ) => Promise<void>
}

export function ImportPreviewPage({
    examId,
    onBack,
    onNext,
    onSaveQuestions,
}: ImportPreviewPageProps) {
    const [rows, setRows] = useState<ParsedImportRow[]>(() => {
        return loadImportRows(examId)
    })
    const [editorState, setEditorState] = useState<EditorState>(null)
    const [pendingDeleteRowId, setPendingDeleteRowId] = useState<string | null>(null)
    const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'success' | 'error'>('idle')
    const [saveMessage, setSaveMessage] = useState<string | null>(null)

    function updateRows(updatedRows: ParsedImportRow[]) {
        setRows(updatedRows)
        setSaveStatus('idle')
        setSaveMessage(null)

        if (updatedRows.length === 0) {
            const result = clearImportRows(examId)

            if (!result.ok) {
                setSaveStatus('error')
                setSaveMessage(result.message)
            }
            return
        }

        const result = saveImportRows(updatedRows, examId)

        if (!result.ok) {
            setSaveStatus('error')
            setSaveMessage(result.message)
        }
    }

    function handleEdit(index: number) {
        const row = rows[index]

        if (!row) {
            return
        }

        setEditorState({
            mode: 'edit',
            index,
            question: row.data,
        })
    }

    function handleAdd() {
        setEditorState({
            mode: 'add',
            question: createEmptyQuestion(),
        })
    }

    function handleDelete(rowId: string) {
        if (!rows.some((row) => row.id === rowId)) {
            return
        }

        setPendingDeleteRowId(rowId)
    }

    function handleConfirmDelete() {
        if (pendingDeleteRowId === null) {
            return
        }

        const updatedRows = rows.filter((row) => {
            return row.id !== pendingDeleteRowId
        })

        updateRows(updatedRows)
        setPendingDeleteRowId(null)
    }

    function handleEditorSave(question: ImportedQuestion) {
        const issues = validateImportedQuestion(question)
        const updatedRow: ParsedImportRow = {
            id: editorState?.mode === 'edit'
                ? rows[editorState.index]?.id ?? createImportRowId()
                : createImportRowId(),
            status: issues.length === 0 ? 'OK' : 'Error',
            data: question,
            issues,
        }

        if (editorState?.mode === 'edit') {
            const updatedRows = rows.map((row, index) => {
                return index === editorState.index
                    ? updatedRow
                    : row
            })

            updateRows(updatedRows)
        } else {
            updateRows([...rows, updatedRow])
        }

        setEditorState(null)
    }

    async function handleSave() {
        if (saveStatus === 'saving' || saveStatus === 'success') {
            return
        }

        setSaveStatus('saving')
        setSaveMessage(null)

        try {
            const questions = rows.map(toQuestionCreatePayload)
            await onSaveQuestions(questions)
            const result = clearImportRows(examId)

            setSaveStatus('success')
            setSaveMessage(
                result.ok
                    ? 'The imported questions were saved.'
                    : `The imported questions were saved. ${result.message}`,
            )
        } catch (error) {
            setSaveStatus('error')
            setSaveMessage(
                error instanceof Error
                    ? error.message
                    : 'The imported questions could not be prepared for saving.',
            )
        }
    }

    if (rows.length === 0) {
        return (
            <Notice title="No imported questions">
                Upload a CSV or DOCX file before opening the import preview.
            </Notice>
        )
    }

    return (
        <div className="import-preview-page">
            <ImportPreviewStep
                rows={rows}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onAdd={handleAdd}
                onSave={handleSave}
                saveStatus={saveStatus}
                saveMessage={saveMessage}
            />

            <footer className="import-preview-navigation">
                <Button
                    type="button"
                    icon="chevronL"
                    disabled={saveStatus === 'saving'}
                    onClick={onBack}
                >
                    Back
                </Button>

                <span className="import-preview-navigation__step">
                    Step 4 of 10
                </span>

                <Button
                    type="button"
                    variant="primary"
                    iconRight="chevronR"
                    disabled={saveStatus !== 'success'}
                    onClick={onNext}
                >
                    Continue to schedule
                </Button>
            </footer>

            {editorState && (
                <QuestionEditor
                    key={
                        editorState.mode === 'edit'
                            ? `edit-${editorState.index}`
                            : 'add'
                    }
                    mode={editorState.mode}
                    question={editorState.question}
                    onSave={handleEditorSave}
                    onCancel={() => setEditorState(null)}
                />
            )}

            <ConfirmDialog
                open={pendingDeleteRowId !== null}
                title="Delete question?"
                body="Are you sure you want to delete this question?"
                confirmLabel="Delete"
                danger
                onClose={() => setPendingDeleteRowId(null)}
                onConfirm={handleConfirmDelete}
            />
        </div>
    )
}
