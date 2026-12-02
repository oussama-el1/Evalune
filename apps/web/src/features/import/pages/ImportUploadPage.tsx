import { useState } from 'react'
import { Button, Notice } from '@evalune/ui'
import { ImportUploadStep } from '../components/ImportUploadStep'
import {
    clearImportRows,
    loadImportRows,
    saveImportRows,
} from '../storage/import-storage'
import type { ParsedImportRow } from '../types/import-types'
import '../styles/import-upload.css'

export interface ImportUploadPageProps {
    examId: string
    onBack: () => void
    onReview: () => void
}

export function ImportUploadPage({
    examId,
    onBack,
    onReview,
}: ImportUploadPageProps) {
    const [parsedRows, setParsedRows] = useState<ParsedImportRow[]>(() => {
        return loadImportRows(examId)
    })
    const [storageError, setStorageError] = useState<string | null>(null)

    function handleParsedRowsChange(rows: ParsedImportRow[]) {
        setParsedRows(rows)

        if (rows.length === 0) {
            const result = clearImportRows(examId)
            setStorageError(result.ok ? null : result.message)
            return
        }

        const result = saveImportRows(rows, examId)
        setStorageError(result.ok ? null : result.message)
    }

    return (
        <div>
            <ImportUploadStep onParsedRowsChange={handleParsedRowsChange} />

            {storageError && (
                <div className="import-upload-storage-error">
                    <Notice tone="error" title="Import could not be stored">
                        {storageError}
                    </Notice>
                </div>
            )}

            <div className="import-upload-actions">
                <Button
                    type="button"
                    icon="chevronL"
                    onClick={onBack}
                >
                    Back
                </Button>

                <Button
                    type="button"
                    variant="primary"
                    iconRight="chevronR"
                    disabled={
                        parsedRows.length === 0 || storageError !== null
                    }
                    onClick={onReview}
                >
                    Review imported questions
                </Button>
            </div>
        </div>
    )
}
