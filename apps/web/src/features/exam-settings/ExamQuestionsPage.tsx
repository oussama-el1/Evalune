import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Button, ConfirmDialog, Field, IconButton, Input, Menu, Notice, Panel, cx } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { replaceDraftExamSelection } from './draft-exam-api'
import { ExamBuilderFooter, examSaveIntent } from './ExamBuilderFooter'
import { ExamBuilderLayout, ExamHydrationFeedback, hydrationAccessLost } from './ExamBuilderLayout'
import { ExamEditorLeaveDialog, useExamEditorNavigation } from './exam-editor-navigation'
import type { ExamDraftSnapshot, PersistedExamEditor } from './exam-hydration'
import { questionIdPattern, readSelectionQuestion, sameQuestionOrder, useSelectionQuestionDetails } from './exam-question-selection'
import { useQuestionReorder } from './use-question-reorder'

const emptySelection: readonly string[] = []
const questionTypes = { qcm_single: 'Single choice', qcm_multiple: 'Multiple choice', short: 'Short answer' }

type SelectionEditor = {
  exam: ExamDraftSnapshot['exam']
  saved: readonly string[]
  version: string
  draft: readonly string[]
}

type Recovery =
  | { kind: 'uncertain'; submitted: readonly string[] }
  | { kind: 'conflict'; message: string }
  | { kind: 'review'; snapshot: ExamDraftSnapshot; message: string; submitted?: readonly string[] }

type Check =
  | { kind: 'save'; key: symbol; intent: 'draft' | 'next'; submitted: readonly string[] }
  | { kind: 'recover'; key: symbol }

export function ExamQuestionsPage({ examId, hydration }: { examId: string; hydration: PersistedExamEditor }) {
  const toast = useToast()
  const [editor, setEditor] = useState<SelectionEditor | null>(null)
  const [candidate, setCandidate] = useState('')
  const [candidateError, setCandidateError] = useState('')
  const [adding, setAdding] = useState(false)
  const addRequest = useRef<AbortController | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const [checking, setChecking] = useState(false)
  const check = useRef<Check | null>(null)
  const [saveError, setSaveError] = useState('')
  const [locked, setLocked] = useState('')
  const [recovery, setRecovery] = useState<Recovery | null>(null)
  const snapshot = hydration.state.status === 'ready' ? hydration.state.snapshot : null
  const loadFailure = hydration.state.status === 'error' ? hydration.state.failure : null
  const dirty = Boolean(editor && !sameQuestionOrder(editor.saved, editor.draft))
  const submittedForRecovery = recovery?.kind === 'uncertain' || recovery?.kind === 'review' ? recovery.submitted : undefined
  const uncertain = submittedForRecovery !== undefined
  const navigation = useExamEditorNavigation({
    examId, step: 'source', protect: dirty || saving || checking || uncertain, pending, reviewAfterSave: confirmClear,
  })
  const proposedIds = editor?.draft ?? emptySelection
  const metadataIds = recovery?.kind === 'review'
    ? [...proposedIds, ...recovery.snapshot.questionIds, ...(recovery.submitted ?? emptySelection)]
    : proposedIds
  const metadata = useSelectionQuestionDetails(metadataIds, editor?.exam.organizationId)
  const archived = editor?.draft.some((id) => {
    const details = metadata.details.get(id.toLowerCase())
    return details?.status === 'available' && details.question.archived
  })
  const readOnly = Boolean(locked) || hydrationAccessLost(loadFailure)
  const saveBlocked = checking || adding || hydration.state.status === 'loading' || Boolean(loadFailure || recovery) || readOnly
  const editDisabled = readOnly || checking || navigation.waiting
  const [reorderStatus, setReorderStatus] = useState('')
  const reorderHint = useId()
  const reorder = useQuestionReorder(proposedIds, editDisabled, (id, target) => move(id, target.id, target.edge))

  if (!editor && snapshot) {
    setEditor({ exam: snapshot.exam, saved: snapshot.questionIds, version: snapshot.updatedAt, draft: snapshot.questionIds })
  }

  useEffect(() => () => addRequest.current?.abort(), [])

  function startCheck(kind: 'recover' | 'initial') {
    if (check.current || pending.current || navigation.acceptedLeave.current) return
    if (kind === 'recover') {
      check.current = { kind: 'recover', key: hydration.retry() }
      setChecking(true)
    } else hydration.retry()
  }

  useEffect(() => {
    const request = check.current
    // A save can consume only the paired read it started, even if a previous pair was ready.
    if (!request || request.key !== hydration.readKey ||
      (hydration.state.status !== 'ready' && hydration.state.status !== 'error')) return
    check.current = null
    setChecking(false)
    if (!editor || !navigation.mounted.current || navigation.acceptedLeave.current || hydration.state.status === 'error') return

    const latest = hydration.state.snapshot
    const lastSeenVersion = recovery?.kind === 'review' ? recovery.snapshot.updatedAt : editor.version
    if (latest.exam.organizationId !== editor.exam.organizationId || Date.parse(latest.updatedAt) < Date.parse(lastSeenVersion)) {
      setSaveError('The server returned older or inconsistent Exam data. Try checking the saved selection again.')
      return
    }

    if (request.kind === 'recover') {
      const matched = submittedForRecovery && sameQuestionOrder(latest.questionIds, submittedForRecovery)
      const message = submittedForRecovery
        ? matched
          ? 'The saved order matches the submitted order. Compare it with your current proposal below.'
          : 'The order currently saved differs from the submitted order. The earlier request may still finish.'
        : recovery?.kind === 'conflict' ? recovery.message : 'Compare the current saved order with your proposal.'
      metadata.retry()
      setRecovery({ kind: 'review', snapshot: latest, message, submitted: submittedForRecovery })
      setSaveError('')
      return
    }

    if (!sameQuestionOrder(editor.saved, latest.questionIds)) {
      setRecovery({ kind: 'review', snapshot: latest,
        message: 'The saved question selection changed since you started editing. Review both orders before saving again.' })
      return
    }
    if (navigation.blocked || archived) return
    setEditor((current) => current && { ...current, exam: latest.exam, version: latest.updatedAt })
    void saveSelection(request, latest.updatedAt)

    async function saveSelection(operation: Extract<Check, { kind: 'save' }>, version: string) {
      pending.current = true
      setSaving(true)
      try {
        const result = await hydration.write(() => replaceDraftExamSelection(examId, operation.submitted, version))
        if (!navigation.mounted.current || navigation.acceptedLeave.current) return
        setEditor((current) => current && {
          ...current, saved: result.questionIds, version: result.updatedAt,
          draft: sameQuestionOrder(current.draft, operation.submitted) ? result.questionIds : current.draft,
        })
        toast.show({ tone: 'success', title: 'Question selection saved' })
        if (operation.intent === 'next') navigation.requestAdvance('saved')
      } catch (error) {
        if (!navigation.mounted.current || navigation.acceptedLeave.current) return
        if (!(error instanceof ApiError) || error.status === 0 || error.status === 408 || error.status >= 500) {
          setRecovery({ kind: 'uncertain', submitted: operation.submitted })
        } else if (error.code === 'ORGANIZATION_SUSPENDED' || error.status === 403) {
          setLocked(error.message)
        } else if (error.status === 404 || error.status === 409) {
          setRecovery({ kind: 'conflict', message: error.status === 404
            ? 'The Exam or one of the selected questions is unavailable. Check the saved selection before continuing.'
            : error.message })
        } else if (error.status !== 401) {
          setSaveError(error.status === 422 ? (error.fieldErrors.questionIds?.join(' ') || error.message) : error.message)
        }
      } finally {
        pending.current = false
        if (navigation.mounted.current) setSaving(false)
        navigation.finishWrite()
      }
    }
  }, [archived, editor, examId, hydration, metadata, navigation, recovery, submittedForRecovery, toast])

  function editSelection(update: (ids: readonly string[]) => readonly string[]) {
    if (readOnly || checking || check.current || navigation.waiting || navigation.acceptedLeave.current) return
    setEditor((current) => current && { ...current, draft: update(current.draft) })
    setSaveError('')
  }

  function move(id: string, anchor: string, edge: 'before' | 'after') {
    if (editDisabled || id === anchor) return
    const from = proposedIds.indexOf(id)
    const target = proposedIds.indexOf(anchor)
    const position = target + Number(edge === 'after') - Number(from < target)
    if (from === -1 || target === -1 || position === from) return
    editSelection((ids) => {
      if (!ids.includes(id) || !ids.includes(anchor)) return ids
      const ordered = ids.filter((selected) => selected !== id)
      ordered.splice(ordered.indexOf(anchor) + Number(edge === 'after'), 0, id)
      return ordered
    })
    setReorderStatus(`Moved question ${from + 1} to position ${position + 1} of ${proposedIds.length}.`)
  }

  function reconcile(useSaved: boolean) {
    if (recovery?.kind !== 'review' || checking || readOnly || navigation.acceptedLeave.current) return
    const { snapshot: latest } = recovery
    setEditor((current) => current && {
      exam: latest.exam, saved: latest.questionIds, version: latest.updatedAt, draft: useSaved ? latest.questionIds : current.draft,
    })
    setRecovery(null)
    setSaveError('')
  }

  function submitSelection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const intent = examSaveIntent(event)
    if (!editor || saveBlocked || pending.current || check.current || addRequest.current || navigation.acceptedLeave.current) return
    if (!dirty) {
      if (intent === 'next') navigation.requestAdvance('clean')
      return
    }
    if (archived) return
    setSaveError('')
    check.current = { kind: 'save', key: hydration.retry(), intent, submitted: [...editor.draft] }
    setChecking(true)
  }

  async function addQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor || readOnly || checking || check.current || pending.current || navigation.acceptedLeave.current || addRequest.current) return
    const id = candidate.trim().toLowerCase()
    if (!questionIdPattern.test(id)) {
      setCandidateError('Enter a valid Question UUID.')
      return
    }
    if (editor.draft.some((selected) => selected.toLowerCase() === id)) {
      setCandidateError('This question is already selected.')
      return
    }

    const controller = new AbortController()
    addRequest.current = controller
    setCandidateError('')
    setAdding(true)
    try {
      const details = await readSelectionQuestion(id, editor.exam.organizationId, controller.signal)
      if (controller.signal.aborted || navigation.acceptedLeave.current) return
      if (details && !details.archived) {
        metadata.remember(id, details)
        editSelection((ids) => ids.some((selected) => selected.toLowerCase() === id) ? ids : [...ids, id])
        setCandidate('')
      } else setCandidateError(details?.archived ? 'Archived questions cannot be added.' : 'This question is unavailable in the Exam’s organization.')
    } catch (error) {
      if (controller.signal.aborted || navigation.acceptedLeave.current) return
      if (error instanceof ApiError && error.status === 401) return
      setCandidateError(error instanceof ApiError && (error.status === 404 || error.status === 403)
        ? 'This question is unavailable in the Exam’s organization.' : 'Could not check this question. Try again.')
    } finally {
      if (addRequest.current === controller) addRequest.current = null
      if (!controller.signal.aborted && navigation.mounted.current) setAdding(false)
    }
  }

  const canCheckRecovery = Boolean(recovery) && !checking && !saving && !adding && !locked

  function questionText(id: string) {
    const entry = metadata.details.get(id.toLowerCase())
    return entry?.status === 'available' ? entry.question.text : undefined
  }

  return (
    <ExamBuilderLayout examId={examId} step="source" saved={editor?.exam ?? null} title={editor?.exam.title ?? 'Add questions'} dirty={dirty}>
      <div className="space-y-4">
        <ExamHydrationFeedback state={hydration.state} retry={() => startCheck(recovery ? 'recover' : 'initial')} hasSaved={Boolean(editor)} />
        {checking && <p role="status" className="text-meta text-muted">Checking saved selection…</p>}
        {saveError && <Notice tone="error" title="Could not save question selection">{saveError}</Notice>}
        {locked && <Notice tone="error" title="Draft is read-only">{locked}</Notice>}
        {recovery && recovery.kind !== 'review' && (
          <Notice tone={uncertain ? 'warning' : 'error'} title={uncertain ? 'Save outcome unknown' : 'Selection needs review'}
            action={<Button disabled={!canCheckRecovery} onClick={() => startCheck('recover')}>Check saved selection</Button>}>
            {recovery.kind === 'uncertain' ? 'Your change may already be saved. Check the current saved order before trying again.' : recovery.message}
          </Notice>
        )}
        {editor && recovery?.kind === 'review' && (
          <Panel title="Review question selection">
            <p className="text-body">{recovery.message}</p>
            <div className="mt-3 grid min-w-0 gap-4 sm:grid-cols-2">
              <ReviewOrder title="Saved order" ids={recovery.snapshot.questionIds} questionText={questionText} />
              <ReviewOrder title="Your proposed order" ids={editor.draft} questionText={questionText} />
              {recovery.submitted && <ReviewOrder title="Last submitted order" ids={recovery.submitted} questionText={questionText} />}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button disabled={editDisabled || adding || Boolean(loadFailure)} onClick={() => reconcile(true)}>Use saved selection</Button>
              <Button disabled={editDisabled || adding || Boolean(loadFailure)} onClick={() => reconcile(false)}>Keep proposed selection</Button>
              <Button disabled={!canCheckRecovery} onClick={() => startCheck('recover')}>Check saved selection</Button>
            </div>
          </Panel>
        )}
        {editor && (
          <>
            <Panel title="Add by Question ID">
              <form noValidate onSubmit={(event) => void addQuestion(event)} className="space-y-3">
                <Field label="Question ID" hint="Enter the exact ID of a Question in this Exam’s organization." error={candidateError || undefined}>
                  <Input value={candidate} onChange={(event) => { setCandidate(event.target.value); setCandidateError('') }}
                    disabled={editDisabled || adding || saving} autoCapitalize="none" spellCheck={false} />
                </Field>
                <Button type="submit" disabled={editDisabled || saving} loading={adding}>Add question</Button>
              </form>
            </Panel>
            <form noValidate onSubmit={submitSelection} className="space-y-6">
              <Panel title="Selected questions" actions={<Button disabled={editDisabled || !editor.draft.length}
                onClick={() => setConfirmClear(true)}>Clear selection</Button>}>
                {archived && <Notice tone="warning" title="Archived questions in selection">
                  Remove archived questions before saving a changed selection.
                </Notice>}
                {proposedIds.length > 1 && !editDisabled && <p id={reorderHint} className="pb-1 text-meta text-muted">
                  Drag a handle to reorder, or open its menu to move a question up or down.
                </p>}
                {editor.draft.length === 0 ? <p className="text-body text-muted">No questions selected. You can continue with an empty draft.</p> : (
                  <ol ref={reorder.list} aria-label="Selected questions" className="divide-y divide-line">
                    {editor.draft.map((id, index) => {
                      const entry = metadata.details.get(id.toLowerCase())
                      const details = entry?.status === 'available' ? entry.question : null
                      const label = `question ${index + 1}`
                      const canReorder = !editDisabled && proposedIds.length > 1
                      const drop = canReorder && reorder.preview?.target?.id === id ? reorder.preview.target.edge : undefined
                      const dragging = canReorder && reorder.preview?.id === id
                      return (
                        <li key={id} data-question-row={id} data-drop-edge={drop} data-dragging={dragging || undefined}
                          className={cx('relative grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-start gap-2 py-2.5 sm:gap-3',
                            dragging && 'bg-ever-50')}>
                          {drop && <span aria-hidden="true" className={cx('pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded bg-ever',
                            drop === 'before' ? 'top-0' : 'bottom-0')} />}
                          <Menu label={`Reorder ${label}`} align="left" items={[
                            { label: 'Move up', icon: 'chevronU', disabled: !canReorder || index === 0,
                              onSelect: () => move(id, proposedIds[index - 1]!, 'before') },
                            { label: 'Move down', icon: 'chevronD', disabled: !canReorder || index === proposedIds.length - 1,
                              onSelect: () => move(id, proposedIds[index + 1]!, 'after') },
                          ]} trigger={(props) => (
                            <IconButton {...props} {...reorder.handle(id, !canReorder || props['aria-expanded'])} icon="drag" size="sm" tooltip={false}
                              label={`Reorder ${label}`} disabled={!canReorder} aria-describedby={canReorder ? reorderHint : undefined}
                              className="touch-none cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-ever disabled:cursor-default"
                              onClick={(event) => { if (!reorder.ignoreClick(event.detail)) props.onClick() }}
                              onKeyDown={(event) => {
                                if (event.key === 'Escape' && reorder.cancelDrag()) event.preventDefault()
                                else props.onKeyDown(event)
                              }} />
                          )} />
                          <span className="pt-1.5 font-mono text-meta text-muted">{index + 1}.</span>
                          <div className="min-w-0 space-y-0.5 wrap-anywhere">
                            <p className="line-clamp-2 text-body">{details?.text ?? id}</p>
                            <p className="text-meta text-muted">{details ? `${questionTypes[details.type]} · ${details.points} pt${details.archived ? ' · Archived' : ''}`
                              : entry ? 'Question details unavailable' : 'Loading question details…'}</p>
                            {entry?.status === 'unavailable' && <Button size="sm" aria-label={`Retry details for ${label}`}
                              onClick={() => metadata.retry(id.toLowerCase())}>Retry details</Button>}
                          </div>
                          <IconButton icon="trash" tone="danger" size="sm" label={`Remove ${label} from Exam`} disabled={editDisabled}
                            className="focus-visible:outline-2 focus-visible:outline-ever"
                            onClick={() => editSelection((ids) => ids.filter((selected) => selected !== id))} />
                        </li>
                      )
                    })}
                  </ol>
                )}
                <p role="status" className="sr-only">{reorderStatus}</p>
              </Panel>
              <ExamBuilderFooter examId={examId} step="source" saving={saving} saveDisabled={saveBlocked || !dirty || Boolean(archived) || navigation.waiting}
                nextDisabled={saveBlocked || Boolean(dirty && archived) || navigation.waiting} />
            </form>
          </>
        )}
      </div>
      <ConfirmDialog open={confirmClear} title="Clear the question selection?" confirmLabel="Clear selection"
        body="This removes every question from the proposed Exam selection. Save the draft to apply it."
        onClose={() => setConfirmClear(false)} onConfirm={() => editSelection(() => [])} danger />
      <ExamEditorLeaveDialog step="source" title="Leave question selection?" navigation={navigation} uncertain={saving || uncertain} />
    </ExamBuilderLayout>
  )
}

function ReviewOrder({ title, ids, questionText }: {
  title: string
  ids: readonly string[]
  questionText: (id: string) => string | undefined
}) {
  return (
    <div className="min-w-0">
      <h3 className="font-medium">{title}</h3>
      {ids.length ? <ol className="list-decimal space-y-1 pl-5 text-meta wrap-anywhere">
        {ids.map((id, index) => {
          const text = questionText(id)
          return <li key={`${id}:${index}`}>
            {text && <span className="line-clamp-2">{text}</span>}
            <span className="font-mono text-muted">{id}</span>
          </li>
        })}
      </ol> : <p className="text-meta text-muted">Empty selection</p>}
    </div>
  )
}
