import {
    useEffect,
    useRef,
    useState,
} from 'react'
import {
    Button,
    FileUploader,
    Notice,
    Panel,
    type UploadItem,
} from '@evalune/ui'
import type {
    ImportFileError,
    ImportFormat,
    ImportSelection,
    ParsedImportRow,
} from '../types/import-types'
import { parseCsvFile } from '../parsers/csv-parser'
import { downloadCsvTemplate } from '../templates/csv-template'
import { validateImportFile } from '../validation/import-file-validator'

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

function formatFileSize(size: number): string {
    if (size < 1024) {
        return `${size} B`
    }

    return `${(size / 1024).toFixed(1)} KB`
}

export function ImportUploadStep({
    onParsedRowsChange,
}: ImportUploadStepProps) {
    const [error, setError] = useState<ImportFileError | null>(null)
    const [selection, setSelection] = useState<ImportSelection | null>(null)
    const [currentFile, setCurrentFile] = useState<File | null>(null)
    const [processingProgress, setProcessingProgress] = useState<number | null>(null)
    const [targetProgress, setTargetProgress] = useState<number | null>(null)
    const [templateError, setTemplateError] = useState<string | null>(null)
    const processingRun = useRef(0)

    useEffect(() => {
        return () => {
            processingRun.current += 1
        }
    }, [])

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

    function clearFile() {
        processingRun.current += 1
        setCurrentFile(null)
        setSelection(null)
        setError(null)
        setProcessingProgress(null)
        setTargetProgress(null)
        onParsedRowsChange([])
    }

    async function processFile(file: File): Promise<void> {
        const run = processingRun.current + 1
        processingRun.current = run
        setCurrentFile(file)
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

        setSelection({ file, format })

        try {
            const contentError = validateImportFile(file, format)

            if (run !== processingRun.current) {
                return
            }

            if (contentError) {
                setSelection(null)
                setProcessingProgress(null)
                setTargetProgress(null)
                setError({ fileName: file.name, message: contentError })
                return
            }

            const updateTargetProgress = (progress: number) => {
                if (run === processingRun.current) {
                    setTargetProgress(progress)
                }
            }
            let rows: ParsedImportRow[]

            if (format === 'csv') {
                rows = await parseCsvFile(file, updateTargetProgress)
            } else {
                const { parseDocxFile } = await import('../parsers/docx-parser')
                rows = await parseDocxFile(file, updateTargetProgress)
            }

            if (run !== processingRun.current) {
                return
            }

            onParsedRowsChange(rows)
        } catch (caughtError) {
            if (run !== processingRun.current) {
                return
            }

            const message = caughtError instanceof Error
                ? caughtError.message
                : `Unable to parse the ${format.toUpperCase()} file.`

            setSelection(null)
            setProcessingProgress(null)
            setTargetProgress(null)
            setError({ fileName: file.name, message })
        }
    }

    function handleCsvTemplateDownload() {
        setTemplateError(null)

        try {
            downloadCsvTemplate()
        } catch {
            setTemplateError('The CSV template could not be downloaded.')
        }
    }

    async function handleDocxTemplateDownload() {
        setTemplateError(null)

        try {
            const { downloadDocxTemplate } = await import(
                '../templates/docx-template'
            )
            await downloadDocxTemplate()
        } catch {
            setTemplateError('The DOCX template could not be downloaded.')
        }
    }

    const uploadItem: UploadItem | null = error && currentFile
        ? {
            name: error.fileName,
            size: formatFileSize(currentFile.size),
            status: 'error',
            error: error.message,
            canRetry: true,
        }
        : selection
            ? {
                name: selection.file.name,
                size: formatFileSize(selection.file.size),
                status: processingProgress === null ? 'done' : 'uploading',
                progress: processingProgress ?? undefined,
            }
            : null

    return (
        <Panel title="Import questions">
            <FileUploader
                label="CSV or DOCX file"
                accept=".csv,text/csv,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                hint="CSV or DOCX up to 1 MB"
                item={uploadItem}
                onSelect={(file) => {
                    void processFile(file)
                }}
                onCancel={clearFile}
                onRetry={() => {
                    if (currentFile) {
                        void processFile(currentFile)
                    }
                }}
                onDelete={clearFile}
            />

            <div className="import-upload-templates">
                <Button
                    type="button"
                    size="sm"
                    icon="download"
                    onClick={handleCsvTemplateDownload}
                >
                    CSV template
                </Button>

                <Button
                    type="button"
                    size="sm"
                    icon="download"
                    onClick={() => {
                        void handleDocxTemplateDownload()
                    }}
                >
                    DOCX template
                </Button>

                <p className="import-upload-template-hint">
                    Templates include the required fields and example questions.
                </p>
            </div>

            {templateError && (
                <div className="import-upload-template-error">
                    <Notice tone="error" title="Template download failed">
                        {templateError}
                    </Notice>
                </div>
            )}
        </Panel>
    )
}
