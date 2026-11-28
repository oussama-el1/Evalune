import { useEffect, useState, type ChangeEvent, type DragEvent } from 'react'
import type {ImportFileError, ImportFormat, ImportSelection, ParsedImportRow} from '../types/import-types'
import { parseCsvFile } from '../parsers/csv-parser'
import { parseDocxFile } from '../parsers/docx-parser'
import { downloadCsvTemplate } from '../templates/csv-template'
import { downloadDocxTemplate } from '../templates/docx-template'
import '../styles/import-upload.css'

const MAX_FILE_SIZE = 1024 * 1024

interface ImportUploadStepProps {
    onParsedRowsChange: (rows: ParsedImportRow[]) => void
}

function detectImportFormat(file: File): ImportFormat | null {
    const fileName = file.name.toLowerCase()

    if (fileName.endsWith('.csv')) {
        return 'csv'
    }

    if (fileName.endsWith('.docx')) {
        return 'docx'
    }

    return null
}

export function ImportUploadStep({ onParsedRowsChange }: ImportUploadStepProps) {
    const [error, setError] = useState<ImportFileError | null>(null)
    const [selection, setSelection] = useState<ImportSelection | null>(null)
    const [isDragging, setIsDragging] = useState(false)
    const [processingProgress, setProcessingProgress] = useState<number | null>(null)
    const [targetProgress, setTargetProgress] = useState<number | null>(null)

    useEffect(() => {
        if (processingProgress === null || targetProgress === null) {
            return
        }

        if (processingProgress >= 1) {
            const hideProgress = window.setTimeout(() => {
                setProcessingProgress(null)
                setTargetProgress(null)
            }, 300)

            return () => window.clearTimeout(hideProgress)
        }

        if (processingProgress >= targetProgress) {
            return
        }

        const updateProgress = window.setTimeout(() => {
            setProcessingProgress((currentProgress) => {
                if (currentProgress === null) {
                    return null
                }

                return Math.min(currentProgress + 0.025, targetProgress)
            })
        }, 30)

        return () => window.clearTimeout(updateProgress)
    }, [processingProgress, targetProgress])

    function handleRemoveFile() {
        setSelection(null)
        setError(null)
        setProcessingProgress(null)
        setTargetProgress(null)
        onParsedRowsChange([])
    }

    async function processFile(file: File): Promise<void> {
        setSelection(null)
        setError(null)
        setProcessingProgress(0)
        setTargetProgress(0)
        onParsedRowsChange([])

        const format = detectImportFormat(file)

        if (!format) {
            setError({
                fileName: file.name,
                message: 'Only CSV and DOCX files are accepted.',
            })
            setProcessingProgress(null)
            setTargetProgress(null)

            return
        }

        if (file.size > MAX_FILE_SIZE) {
            const sizeInMB = (file.size / (1024 * 1024)).toFixed(1)

            setError({
                fileName: file.name,
                message: `File is ${sizeInMB} MB. The limit is 1 MB.`,
            })
            setProcessingProgress(null)
            setTargetProgress(null)

            return
        }

        setSelection({
            file,
            format,
        })

        try {
            const rows = format === 'csv'
                ? await parseCsvFile(file, setTargetProgress)
                : await parseDocxFile(file, setTargetProgress)

            onParsedRowsChange(rows)
        } catch (error) {
            const message = error instanceof Error
                ? error.message
                : `Unable to parse the ${format.toUpperCase()} file.`

            setSelection(null)
            setProcessingProgress(null)
            setTargetProgress(null)
            setError({
                fileName: file.name,
                message,
            })
        }
    }

    function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0]

        if (!file) {
            return
        }

        void processFile(file)
        event.target.value = ''
    }

    function handleDragOver(event: DragEvent<HTMLDivElement>) {
        event.preventDefault()
        setIsDragging(true)
    }

    function handleDragLeave() {
        setIsDragging(false)
    }

    function handleDrop(event: DragEvent<HTMLDivElement>) {
        event.preventDefault()
        setIsDragging(false)

        const file = event.dataTransfer.files[0]

        if (!file) {
            return
        }

        void processFile(file)
    }

    return (
        <section className="import-upload">
            <header className="import-upload-header">
                <h1>Import questions</h1>
            </header>

            <div className="import-upload-content">
                <div
                    className={
                        isDragging
                            ? 'import-upload-dropzone import-upload-dropzone--dragging'
                            : 'import-upload-dropzone'
                    }
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                >
                    <svg className="import-upload-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 3v12" />
                        <path d="m17 8-5-5-5 5" />
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    </svg>

                    <p className="import-upload-instruction">
                        Drag a CSV or DOCX file here, or{' '}
                        <label className="import-upload-file-label" htmlFor="import-file">
                            choose a file
                        </label>
                    </p>

                    <input id="import-file" className="import-upload-file-input" type="file" accept=".csv,.docx" onChange={handleFileChange}/>

                    <p className="import-upload-file-hint">
                        CSV or DOCX up to 1 MB
                    </p>
                </div>

                <div className="import-upload-status">
                {error && (
                    <div className="import-upload-error-row">
                    <svg className="import-upload-file-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <path d="M14 2v6h6" />
                    </svg>

                    <div className="import-upload-file-details">
                        <p className="import-upload-file-name">
                            {error.fileName}
                        </p>

                        <p className="import-upload-error-message">
                            {error.message}
                        </p>
                    </div>

                    <label className="import-upload-retry-button" htmlFor="import-file">
                        Retry
                    </label>
                    </div>
                )}

                {selection && (
                    <div className="import-upload-selected-row">
                    <svg className="import-upload-file-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <path d="M14 2v6h6" />
                    </svg>

                    <div className="import-upload-file-details">
                        <p className="import-upload-file-name">
                            {selection.file.name}
                        </p>

                        <p className="import-upload-file-format">
                            {selection.format.toUpperCase()} file
                        </p>

                        {processingProgress !== null && (
                            <div className="import-upload-progress">
                                <div className="import-upload-progress__track">
                                    <div
                                        className="import-upload-progress__bar"
                                        style={{
                                            width: `${Math.round(processingProgress * 100)}%`,
                                        }}
                                    />
                                </div>

                                <span>
                                    {Math.round(processingProgress * 100)}%
                                </span>
                            </div>
                        )}
                    </div>

                    <button className="import-upload-remove-button" type="button" onClick={handleRemoveFile}>
                        ×
                    </button>
                    </div>
                )}
                </div>

                <div className="import-upload-templates">
                    <button className="import-upload-template-button" type="button" onClick={downloadCsvTemplate}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 15V3" />
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <path d="m7 10 5 5 5-5" />
                        </svg>
                        CSV template
                    </button>

                    <button className="import-upload-template-button" type="button" onClick={downloadDocxTemplate}>
                        <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        >
                        <path d="M12 15V3" />
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                        <path d="m7 10 5 5 5-5" />
                        </svg>

                        DOCX template
                    </button>

                    <p className="import-upload-template-hint">
                        Templates include the required fields and example questions.
                    </p>
                </div>
            </div>
        </section>
    )
}
