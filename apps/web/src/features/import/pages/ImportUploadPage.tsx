import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ImportUploadStep } from '../components/ImportUploadStep'
import { clearImportRows, loadImportRows, saveImportRows} from '../storage/import-storage'
import type { ParsedImportRow } from '../types/import-types'
import '../styles/import-upload.css'

export function ImportUploadPage() {
    const [parsedRows, setParsedRows] = useState<ParsedImportRow[]>(loadImportRows)
    const navigate = useNavigate()

    function handleParsedRowsChange(rows: ParsedImportRow[]) {
        setParsedRows(rows)

        if (rows.length === 0) {
            clearImportRows()
            return
        }

        saveImportRows(rows)
    }

    function handleReview() {
        if (parsedRows.length === 0) {
            return
        }

        navigate('/teacher/exams/new/preview')
    }

    return (
        <div>
            <ImportUploadStep onParsedRowsChange={handleParsedRowsChange} />
            <div className="import-upload-actions">
                <button
                    type="button"
                    className="import-upload-review-button"
                    disabled={parsedRows.length === 0}
                    onClick={handleReview}
                >
                    Review imported questions

                    <svg
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="import-upload-review-icon"
                    >
                        <path d="m9 18 6-6-6-6" />
                    </svg>
                </button>
            </div>
        </div>
    )
}
