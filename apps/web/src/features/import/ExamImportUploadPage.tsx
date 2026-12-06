import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { MAX_IMPORT_SAVE_QUESTIONS } from '@evalune/contracts'
import { Button, FileUploader, Notice, Panel, type UploadItem } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ExamBuilderLayout, ExamHydrationFeedback } from '@/features/exam-settings/ExamBuilderLayout'
import { examStepPath } from '@/features/exam-settings/exam-builder-steps'
import type { PersistedExamEditor } from '@/features/exam-settings/exam-hydration'
import type { ImportRow } from './import-row'
import { loadImport, storeImport } from './import-storage'
import { ImportFileError, parseCsvRows } from './parsers/csv-parser'
import { downloadCsvTemplate } from './templates/csv-template'

/** docs/features.md: a .docx or .csv file of at most 10 MB. */
const MAX_FILE_BYTES = 10 * 1024 * 1024

type Reading = { file: File; status: 'reading' } | { file: File; status: 'error'; message: string }

export function ExamImportUploadPage({ examId, hydration }: { examId: string; hydration: PersistedExamEditor }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [reading, setReading] = useState<Reading | null>(null)
  const [templateError, setTemplateError] = useState<string | null>(null)
  const waiting = loadImport(examId)
  const exam = hydration.state.status === 'ready' ? hydration.state.snapshot.exam : null
  // The "Import CSV" / "Import DOCX" cards pass ?format=; any other way in (step list, Back) has none, and the
  // drop zone takes both formats, so the title stays neutral then.
  const requested = searchParams.get('format')
  const format = requested === 'csv' ? 'CSV' : requested === 'docx' ? 'DOCX' : null

  async function readFile(file: File) {
    setReading({ file, status: 'reading' })
    try {
      const rows = await readRows(file)
      const stored = storeImport(examId, { fileName: file.name, rows, saveId: crypto.randomUUID() })
      if (!stored) throw new ImportFileError('This browser could not keep the questions. Leave private browsing and try again.')
      void navigate(examStepPath(examId, 'preview'))
    } catch (error) {
      const message = error instanceof ImportFileError ? error.message : `${file.name} could not be read.`
      setReading({ file, status: 'error', message })
    }
  }

  async function downloadTemplate(kind: 'csv' | 'docx') {
    setTemplateError(null)
    try {
      if (kind === 'csv') downloadCsvTemplate()
      else await (await import('./templates/docx-template')).downloadDocxTemplate()
    } catch {
      setTemplateError(`The ${kind.toUpperCase()} template could not be downloaded.`)
    }
  }

  return (
    <ExamBuilderLayout examId={examId} step="upload" saved={exam} title={exam?.title ?? 'Import questions'} dirty={false}>
      <div className="space-y-4">
        <ExamHydrationFeedback state={hydration.state} retry={hydration.retry} hasSaved={Boolean(exam)} />
        {waiting && (
          <Notice tone="info" title={waitingTitle(waiting.rows.length)}
            action={<LinkButton to={examStepPath(examId, 'preview')} size="sm">Review them</LinkButton>}>
            From {waiting.fileName}. A new file replaces them.
          </Notice>
        )}
        <Panel title={`Import questions from ${format === 'CSV' ? 'a CSV file' : format === 'DOCX' ? 'a Word document' : 'a CSV or Word file'}`}>
          <FileUploader
            label="CSV or DOCX file"
            accept=".csv,text/csv,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            hint={`CSV or DOCX up to 10 MB, at most ${MAX_IMPORT_SAVE_QUESTIONS} questions. Nothing is saved until you confirm.`}
            item={uploadItem(reading)}
            disabled={reading?.status === 'reading'}
            onSelect={(file) => void readFile(file)}
            onCancel={() => setReading(null)}
            onRetry={() => reading && void readFile(reading.file)}
            onDelete={() => setReading(null)}
          />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button size="sm" icon="download" onClick={() => void downloadTemplate('csv')}>CSV template</Button>
            <Button size="sm" icon="download" onClick={() => void downloadTemplate('docx')}>DOCX template</Button>
            <span className="text-meta text-muted">Word files must follow the DOCX template.</span>
          </div>
          {templateError && <p role="alert" className="mt-2 text-meta text-oxide">{templateError}</p>}
        </Panel>
        <div className="flex flex-wrap justify-between gap-2">
          <LinkButton to={examStepPath(examId, 'source')} icon="chevronL">Back</LinkButton>
          {waiting && <LinkButton to={examStepPath(examId, 'preview')} variant="primary">Review imported questions</LinkButton>}
        </div>
      </div>
    </ExamBuilderLayout>
  )
}

async function readRows(file: File): Promise<ImportRow[]> {
  const name = file.name.toLowerCase()
  if (file.size > MAX_FILE_BYTES) {
    throw new ImportFileError(`The file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 10 MB.`)
  }
  if (name.endsWith('.csv')) return parseCsvRows(await file.text())
  if (name.endsWith('.docx')) return (await import('./parsers/docx-parser')).parseDocxFile(file)
  throw new ImportFileError('Only .csv and .docx files can be imported. Save a .doc file as .docx first.')
}

function waitingTitle(count: number): string {
  return `${count} imported ${count === 1 ? 'question is' : 'questions are'} waiting`
}

function uploadItem(reading: Reading | null): UploadItem | null {
  if (!reading) return null
  const size = `${(reading.file.size / 1024).toFixed(1)} KB`
  return reading.status === 'reading'
    ? { name: reading.file.name, size, status: 'uploading' }
    : { name: reading.file.name, size, status: 'error', error: reading.message, canRetry: true }
}
