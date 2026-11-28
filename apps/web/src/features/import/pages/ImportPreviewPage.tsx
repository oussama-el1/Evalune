import { useState } from 'react'
import { Navigate } from 'react-router'
import { DeleteQuestionDialog } from '../components/DeleteQuestionDialog'
import { ImportPreviewStep } from '../components/ImportPreviewStep'
import { QuestionEditor } from '../components/QuestionEditor'
import { clearImportRows, loadImportRows, saveImportRows} from '../storage/import-storage'
import type { ImportedQuestion, ParsedImportRow} from '../types/import-types'
import { validateImportedQuestion } from '../validation/import-validator'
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
        imageFileId: null,
    }
}

export function ImportPreviewPage() {
    const [rows, setRows] = useState<ParsedImportRow[]>(loadImportRows)
    const [editorState, setEditorState] = useState<EditorState>(null)
    const [pendingDeleteIndex, setPendingDeleteIndex] = useState<number | null>(null)

    function updateRows(updatedRows: ParsedImportRow[]) {
        setRows(updatedRows)

        if (updatedRows.length === 0) {
            clearImportRows()
            return
        }

        saveImportRows(updatedRows)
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

    function handleDelete(index: number) {
        if (!rows[index]) {
            return
        }

        setPendingDeleteIndex(index)
    }

    function handleConfirmDelete() {
        if (pendingDeleteIndex === null) {
            return
        }

        const updatedRows = rows.filter((_, rowIndex) => {
            return rowIndex !== pendingDeleteIndex
        })

        updateRows(updatedRows)
        setPendingDeleteIndex(null)
    }

    function handleEditorSave(question: ImportedQuestion) {
        const issues = validateImportedQuestion(question)
        const updatedRow: ParsedImportRow = {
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

    function handleSave() {
        saveImportRows(rows)
        // i need to add backend call
    }

    if (rows.length === 0) {
        return <Navigate to="/teacher/exams/new/upload" replace />
    }

    return (
        <div className="import-preview-page">
            <ImportPreviewStep
                rows={rows}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onAdd={handleAdd}
                onSave={handleSave}
            />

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

            {pendingDeleteIndex !== null && (
                <DeleteQuestionDialog
                    onCancel={() => setPendingDeleteIndex(null)}
                    onConfirm={handleConfirmDelete}
                />
            )}
        </div>
    )
}
