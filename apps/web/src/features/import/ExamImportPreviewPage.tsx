import { useMemo, useState, type ReactNode } from 'react'
import { Button, ConfirmDialog, Notice, Segmented } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ExamBuilderLayout, ExamHydrationFeedback } from '@/features/exam-settings/ExamBuilderLayout'
import { examStepPath } from '@/features/exam-settings/exam-builder-steps'
import type { PersistedExamEditor } from '@/features/exam-settings/exam-hydration'
import { newQuestionDraft, type QuestionDraft } from '@/features/question-editor/question-draft'
import { ApiError } from '@/lib/api'
import { saveImportedQuestions } from './import-api'
import { findDuplicateTexts, newRow, rowRequest, rowStatus, type ImportRow, type ImportRowStatus } from './import-row'
import { clearImport, loadImport, storeImport, type StoredImport } from './import-storage'
import { ImportRowCard } from './ImportRowCard'
import { ImportRowDrawer } from './ImportRowDrawer'

type Filter = 'All' | ImportRowStatus
type Editing = { index: number | null; title: string; draft: QuestionDraft }
type SaveFailure = { title: string; message: string }

const filters = (['All', 'OK', 'Check', 'Error'] as const).map((value) => ({ value, label: value }))

export function ExamImportPreviewPage({ examId, hydration }: { examId: string; hydration: PersistedExamEditor }) {
  const [stored, setStored] = useState<StoredImport | null>(() => loadImport(examId))
  const [filter, setFilter] = useState<Filter>('All')
  const [editing, setEditing] = useState<Editing | null>(null)
  const [deleting, setDeleting] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<SaveFailure | null>(null)
  const [savedCount, setSavedCount] = useState<number | null>(null)
  const rows = useMemo(() => stored?.rows ?? [], [stored])
  const duplicates = useMemo(() => findDuplicateTexts(rows), [rows])
  const statuses = rows.map((row) => rowStatus(row, duplicates.get(row.id)))
  const counts = countStatuses(statuses)
  // Only rows that can be saved count: an Error row's points (blank, negative, text) would make the total wrong.
  const totalPoints = rows.reduce(
    (sum, row, index) => sum + (statuses[index] === 'Error' ? 0 : Number(row.draft.pointsText) || 0), 0)
  const exam = hydration.state.status === 'ready' ? hydration.state.snapshot.exam : null
  const canSave = Boolean(exam) && rows.length > 0 && counts.Error === 0 && !saving

  function changeRows(next: ImportRow[]) {
    if (!stored) return
    if (next.length === 0) {
      discardImport()
      return
    }
    // New rows are a new save; a retry of the earlier save could otherwise return its old result.
    const updated = { ...stored, rows: next, saveId: crypto.randomUUID() }
    setStored(updated)
    setFailure(storeImport(examId, updated) ? null : { title: 'Changes not kept', message: 'This browser could not store the preview.' })
  }

  /** With no question left, nothing is waiting to be saved: same as no import. */
  function discardImport() {
    clearImport(examId)
    setStored(null)
    setFailure(null)
  }

  function applyEdit(draft: QuestionDraft) {
    if (!editing) return
    // Opening a row and applying it counts as checking it, so its reading notes go away.
    const edited = editing.index === null ? newRow(draft) : { ...rows[editing.index]!, draft, problems: [], notes: [] }
    changeRows(editing.index === null ? [...rows, edited] : rows.map((row, index) => index === editing.index ? edited : row))
    setEditing(null)
  }

  async function save() {
    if (!stored || !canSave) return
    const questions = rows.map(rowRequest).filter((request) => request !== null)
    setSaving(true)
    setFailure(null)
    try {
      const result = await hydration.write(() => saveImportedQuestions(examId, { saveId: stored.saveId, questions }))
      clearImport(examId)
      setStored(null)
      setSavedCount(result.questionIds.length)
      hydration.retry()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return
      showSaveFailure(error)
      // The wizard set the draft aside while writing; read it again so Save can be retried.
      hydration.retry()
    } finally {
      setSaving(false)
    }
  }

  function showSaveFailure(error: unknown) {
    if (!(error instanceof ApiError) || error.status === 0 || error.status >= 500) {
      setFailure({ title: 'Save outcome unknown', message: 'The answer was lost. Select Save again: the same questions are never saved twice.' })
      return
    }
    const rowErrors = Object.entries(error.fieldErrors).filter(([field]) => /^rows\.\d+\./.test(field))
    if (error.status === 422 && rowErrors.length > 0) {
      changeRows(rows.map((row, index) => ({ ...row, problems: [...row.problems, ...serverProblems(rowErrors, index)] })))
    }
    setFailure({ title: "Couldn't save the questions", message: error.message })
  }

  if (savedCount !== null) {
    return (
      <PreviewLayout examId={examId} hydration={hydration}>
        <Notice tone="success" title="Questions saved to the exam">
          {savedCount} {savedCount === 1 ? 'question was' : 'questions were'} added to the end of the exam and to your question bank.
        </Notice>
        <div className="flex flex-wrap justify-between gap-2">
          <LinkButton to={examStepPath(examId, 'source')} icon="chevronL">Back to questions</LinkButton>
          <LinkButton to={examStepPath(examId, 'schedule')} variant="primary">Continue to schedule</LinkButton>
        </div>
      </PreviewLayout>
    )
  }

  if (!stored) {
    return (
      <PreviewLayout examId={examId} hydration={hydration}>
        <Notice title="No imported questions" action={<LinkButton to={examStepPath(examId, 'upload')} size="sm">Upload a file</LinkButton>}>
          Upload a CSV or DOCX file to review its questions here.
        </Notice>
      </PreviewLayout>
    )
  }

  const shown = rows.map((row, index) => ({ row, index })).filter(({ index }) => filter === 'All' || statuses[index] === filter)

  return (
    <PreviewLayout examId={examId} hydration={hydration}>
      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-line bg-surface px-4 py-3">
        <Segmented options={filters} value={filter} onChange={setFilter} label="Filter by status" />
        <span className="text-meta text-muted tnum">
          <span className="font-medium text-leaf">{counts.OK} OK</span> · <span className="font-medium text-signal-ink">{counts.Check} Check</span>
          {' · '}<span className="font-medium text-oxide">{counts.Error} Error</span> · {rows.length} {rows.length === 1 ? 'question' : 'questions'} · {totalPoints} {totalPoints === 1 ? 'point' : 'points'}
        </span>
        <Button className="ml-auto" size="sm" icon="plus" disabled={saving}
          onClick={() => setEditing({ index: null, title: 'Add question', draft: newQuestionDraft() })}>Add question</Button>
      </div>
      <p className="text-meta text-muted">From {stored.fileName}. Nothing becomes part of the exam until you select Save questions.</p>
      {failure && <Notice tone={failure.title === 'Save outcome unknown' ? 'warning' : 'error'} title={failure.title}>{failure.message}</Notice>}

      <ol aria-label="Imported questions" className="space-y-2">
        {shown.map(({ row, index }) => (
          <ImportRowCard key={row.id} row={row} position={index + 1} duplicateOf={duplicates.get(row.id)} disabled={saving}
            onEdit={() => setEditing({ index, title: `Edit question ${index + 1}`, draft: row.draft })}
            onDelete={() => setDeleting(index)} />
        ))}
        {shown.length === 0 && (
          <li className="rounded-lg border border-line bg-surface p-8 text-center text-body text-muted">
            No questions with status {filter}.
          </li>
        )}
      </ol>

      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3">
        <span className="text-meta text-muted">{footerMessage(counts, rows.length)}</span>
        <Button variant="primary" loading={saving} disabled={!canSave} onClick={() => void save()}>Save questions</Button>
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <LinkButton to={examStepPath(examId, 'upload')} icon="chevronL">Back</LinkButton>
      </div>

      <ImportRowDrawer editing={editing} onApply={applyEdit} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          changeRows(rows.filter((_, index) => index !== deleting))
          setDeleting(null)
        }}
        title={`Delete question ${(deleting ?? 0) + 1}?`}
        body={rows.length === 1 ? 'It is the last question, so the import is discarded.' : 'It is removed from this preview only.'}
        confirmLabel="Delete"
        danger
      />
    </PreviewLayout>
  )
}

function PreviewLayout({ examId, hydration, children }: { examId: string; hydration: PersistedExamEditor; children: ReactNode }) {
  const exam = hydration.state.status === 'ready' ? hydration.state.snapshot.exam : null
  return (
    <ExamBuilderLayout examId={examId} step="preview" saved={exam} title={exam?.title ?? 'Import preview'} dirty={false}>
      <div className="space-y-4">
        <ExamHydrationFeedback state={hydration.state} retry={hydration.retry} hasSaved={Boolean(exam)} />
        {children}
      </div>
    </ExamBuilderLayout>
  )
}

function countStatuses(statuses: readonly ImportRowStatus[]): Record<ImportRowStatus, number> {
  const counts = { OK: 0, Check: 0, Error: 0 }
  for (const status of statuses) counts[status] += 1
  return counts
}

function footerMessage(counts: Record<ImportRowStatus, number>, total: number): string {
  if (total === 0) return 'Add at least one question to save.'
  if (counts.Error > 0) return `Fix ${counts.Error} ${counts.Error === 1 ? 'error' : 'errors'} to save.`
  if (counts.Check > 0) return `${counts.Check} ${counts.Check === 1 ? 'item' : 'items'} to check. You can still save.`
  return 'All questions are ready.'
}

/** The server names fields like "rows.3.options"; keep only this row's messages. */
function serverProblems(rowErrors: readonly [string, string[]][], index: number): string[] {
  const prefix = `rows.${index}.`
  return rowErrors.filter(([field]) => field.startsWith(prefix)).flatMap(([, messages]) => messages)
}
