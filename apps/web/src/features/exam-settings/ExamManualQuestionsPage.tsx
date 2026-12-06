import { useCallback, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { QuestionResponse } from '@evalune/contracts'
import { Button, ConfirmDialog, cx, IconButton, Notice, Panel, Spinner } from '@evalune/ui'
import { QuestionForm } from '@/features/question-editor/QuestionForm'
import { QuestionImageField } from '@/features/question-editor/QuestionImageField'
import { QuestionPreviewDialog } from '@/features/question-editor/QuestionPreviewDialog'
import { draftFromQuestion, validateDraft } from '@/features/question-editor/question-draft'
import { useQuestionEditor } from '@/features/question-editor/use-question-editor'
import { questionIdPattern, questionTypeLabels, type QuestionDetails } from './exam-question-selection'
import { ExamQuestionDropMarker, ExamQuestionReorderHandle } from './ExamQuestionReorderHandle'
import { useQuestionReorder } from './use-question-reorder'


function isTimestamp(value: unknown) {
  if (typeof value !== 'string') return false
  const date = new Date(value)
  return !Number.isNaN(date.getTime()) && date.toISOString() === value
}

export function validateExamQuestion(question: QuestionResponse, organizationId: string, ownerId: string, expectedId?: string) {
  if (!question || typeof question.id !== 'string' || !questionIdPattern.test(question.id) ||
    (expectedId && question.id.toLowerCase() !== expectedId.toLowerCase()) ||
    question.organizationId !== organizationId || question.ownerId !== ownerId ||
    !isTimestamp(question.createdAt) || !isTimestamp(question.updatedAt) ||
    (question.archivedAt !== null && !isTimestamp(question.archivedAt)) ||
    (question.imageFileId !== null && (typeof question.imageFileId !== 'string' || !questionIdPattern.test(question.imageFileId))) ||
    typeof question.text !== 'string' || !Number.isFinite(question.points) ||
    !Array.isArray(question.tags) || question.tags.some((tag) => typeof tag !== 'string') ||
    !Array.isArray(question.options) || question.options.some((option) =>
      !option || typeof option.id !== 'string' || typeof option.text !== 'string') ||
    !Array.isArray(question.correctOptionIds) || question.correctOptionIds.some((id) => typeof id !== 'string')) return false

  if (question.type === 'short') {
    if (typeof question.referenceAnswer !== 'string' || (question.gradingNotes !== null && typeof question.gradingNotes !== 'string') ||
      question.options.length || question.correctOptionIds.length || question.partialCredit !== false) return false
  } else if ((question.type !== 'qcm_single' && question.type !== 'qcm_multiple') ||
    question.referenceAnswer !== null || question.gradingNotes !== null || typeof question.partialCredit !== 'boolean' ||
    (question.type === 'qcm_single' && question.partialCredit !== false)) return false

  return validateDraft(draftFromQuestion(question)).ok
}

export type QuestionAssociation = {
  question: QuestionResponse
  status: 'adding' | 'added' | 'failed' | 'uncertain'
}

export type QuestionWork = { protect: boolean; uncertain: boolean; saving: boolean; pending: RefObject<boolean>; confirmedId?: string }

type ManualProps = {
  organizationId: string
  ownerId: string
  allowed: boolean
  lockReason: string
  waiting: boolean
  creating: boolean
  association: QuestionAssociation | null
  savedIds: readonly string[]
  canAssociate: boolean
  selectionDirty: boolean
  beginAssociation: (creating: boolean) => readonly string[] | null
  associate: (question: QuestionResponse | undefined, consentedIds: readonly string[]) => void
  ids: readonly string[]
  stageQuestion: (question: QuestionResponse) => void
  rememberQuestion: (question: QuestionResponse) => void
  reportWork: (work: QuestionWork | null) => void
  finishWrite: () => void
  leaving: RefObject<boolean>
  onSuspended: (message: string) => void
}

type QuestionTarget = { id?: string; resume?: true }

export function ExamManualQuestionsPage(props: ManualProps & {
  questionDetails: ReadonlyMap<string, QuestionDetails>
  canReadDetails: boolean
  reorderStatus: string
  move: (id: string, anchor: string, edge: 'before' | 'after') => void
  removeFromSelection?: (id: string) => boolean
}) {
  const sidebarTitle = useId()
  const sidebarHeader = useRef<HTMLDivElement>(null)
  const focusAfterRemoval = useRef(false)
  const reorderHint = useId()
  const [target, setTarget] = useState<QuestionTarget & { revision: number }>({ revision: 0 })
  const [work, setWork] = useState<QuestionWork | null>(null)
  const [switchTo, setSwitchTo] = useState<QuestionTarget | null>(null)
  const reportWork = useCallback((next: QuestionWork | null) => {
    setWork(next)
    props.reportWork(next)
  }, [props.reportWork])
  const associating = props.creating || props.association?.status === 'adding'
  const controlsDisabled = props.waiting || Boolean(work?.saving) || associating
  const reorderDisabled = props.waiting || !props.allowed || (Boolean(work?.saving) && !associating)
  const sidebarDisabled = controlsDisabled || !props.allowed
  const reorder = useQuestionReorder(props.ids, reorderDisabled, (id, drop) => props.move(id, drop.id, drop.edge))
  const activeId = (target.id ?? work?.confirmedId)?.toLowerCase()
  const recoverable = props.association?.status === 'failed' || props.association?.status === 'uncertain'
  const canResume = recoverable && props.association?.question.id.toLowerCase() !== activeId
  const activeIndex = props.ids.findIndex((id) => id.toLowerCase() === activeId)
  const heading = activeIndex === -1 ? 'New question' : `Question ${activeIndex + 1}`

  useLayoutEffect(() => {
    if (!focusAfterRemoval.current) return
    focusAfterRemoval.current = false
    sidebarHeader.current?.querySelector('button')?.focus()
  }, [target])

  function switchQuestion(next: QuestionTarget) {
    if (controlsDisabled || work?.pending.current || props.leaving.current) return
    setSwitchTo(null)
    setTarget((current) => ({ ...next, revision: current.revision + 1 }))
  }

  function requestSwitch(next: QuestionTarget) {
    if (sidebarDisabled || work?.pending.current || props.leaving.current ||
      (next.id && next.id.toLowerCase() === activeId)) return
    if (work?.protect) setSwitchTo(next)
    else switchQuestion(next)
  }

  const allowed = props.allowed && (!target.id || props.ids.includes(target.id))
  const removeSelected = activeIndex !== -1 && props.removeFromSelection && !sidebarDisabled ? () => {
    if (work?.pending.current || props.leaving.current || !props.removeFromSelection?.(props.ids[activeIndex])) return
    focusAfterRemoval.current = true
    switchQuestion({})
  } : undefined
  return (
    <div className="@container min-w-0">
      <div className="grid min-w-0 gap-5 @min-[48rem]:min-h-[32rem] @min-[48rem]:grid-cols-[clamp(16.25rem,34cqi,20rem)_minmax(0,1fr)] @min-[48rem]:items-stretch">
        <section aria-labelledby={sidebarTitle} className="min-w-0 rounded-[10px] border border-line bg-surface">
          <div ref={sidebarHeader} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-3">
            <h2 id={sidebarTitle} className="shrink-0 text-card font-semibold whitespace-nowrap text-ink">Questions</h2>
            <Button size="sm" variant="secondary" icon="plus" className="shrink-0"
              disabled={sidebarDisabled} onClick={() => requestSwitch({})}>New question</Button>
          </div>
          {props.ids.length > 1 && !reorderDisabled && <p id={reorderHint} className="sr-only">
            Drag to reorder, or open the menu and choose Move up or Move down.
          </p>}
          {props.ids.length === 0 && <p className="px-4 py-4 text-body text-muted">
            No questions in the Exam selection. Use New question to create one.
          </p>}
          <ol ref={reorder.list} aria-label="Exam questions"
            className="max-h-[min(34rem,55vh)] divide-y divide-line overflow-y-auto has-[[role=menu]]:pb-24 @min-[48rem]:max-h-[34rem]">
            {props.ids.map((id, index) => {
              const entry = props.questionDetails.get(id.toLowerCase())
              const details = props.canReadDetails && entry?.status === 'available' && entry.question.ownerId === props.ownerId
                ? entry.question : null
              const active = index === activeIndex
              const drop = !reorderDisabled && reorder.preview?.target?.id === id ? reorder.preview.target.edge : undefined
              const dragging = !reorderDisabled && reorder.preview?.id === id
              return (
                <li key={id} data-question-row={id} data-drop-edge={drop} data-dragging={dragging || undefined}
                  className={cx('group/question-row relative', dragging && 'bg-ever-100')}>
                  {drop && <ExamQuestionDropMarker edge={drop} />}
                  <button type="button" aria-current={active || undefined}
                    aria-label={`Edit question ${index + 1}. ${details?.text ?? id}`}
                    disabled={sidebarDisabled} onClick={() => requestSwitch({ id })}
                    className={cx('grid min-h-16 w-full grid-cols-[minmax(2ch,auto)_minmax(0,1fr)] content-start items-baseline gap-2 border-l-[3px] py-2.5 pr-3 pl-11 text-left',
                      'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ever disabled:opacity-60',
                      active ? 'border-ever' : 'border-transparent',
                      !dragging && (active ? 'bg-ever-50 enabled:hover:bg-ever-100' : 'enabled:hover:bg-surface-2'))}>
                    <span aria-hidden="true" className={cx('font-mono text-meta tabular-nums', active ? 'font-semibold text-ever' : 'text-muted')}>
                      {index + 1}.
                    </span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm font-medium break-words text-ink">{details?.text ?? id}</span>
                      <span className="mt-0.5 block text-meta break-words text-muted">{details
                        ? `${questionTypeLabels[details.type]} · ${details.points} pt${details.archived ? ' · Archived' : ''}`
                        : props.canReadDetails && !entry ? 'Loading details…' : 'Details unavailable'}</span>
                    </span>
                  </button>
                  {props.ids.length > 1 && !reorderDisabled && (
                    <div className="absolute top-1.5 left-2">
                      <ExamQuestionReorderHandle ids={props.ids} index={index} disabled={false} hint={reorderHint}
                        reorder={reorder} move={props.move} quiet />
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
          <p role="status" className="sr-only">{props.reorderStatus}</p>
        </section>
        <div className="min-w-0 space-y-4 @min-[48rem]:flex @min-[48rem]:flex-col">
          {canResume && <Button disabled={sidebarDisabled} onClick={() => requestSwitch({ resume: true })}>
            Return to saved Question
          </Button>}
          <ManualQuestion key={target.revision} {...props} questionId={target.id} heading={heading}
            allowed={allowed} reportWork={reportWork} onRemove={removeSelected}
            initialQuestion={(target.revision === 0 || target.resume) && allowed ? props.association?.question : undefined} />
        </div>
      </div>
      <ConfirmDialog open={switchTo !== null} title="Switch question?"
        body={work?.uncertain ? 'The previous save may already have reached the server. Unsaved Question edits will be discarded.'
          : 'Unsaved Question edits will be discarded. Your Exam selection will be kept.'}
        confirmLabel="Discard and switch" cancelLabel="Keep editing" danger
        onClose={() => setSwitchTo(null)} onConfirm={() => { if (switchTo) switchQuestion(switchTo) }} />
    </div>
  )
}

function ManualQuestion({ questionId, heading, organizationId, ownerId, allowed, lockReason, waiting, ids, stageQuestion, rememberQuestion, reportWork,
  finishWrite, leaving, onSuspended, creating, association, savedIds, canAssociate, selectionDirty, beginAssociation,
  associate, initialQuestion, onRemove }: ManualProps & {
  questionId?: string; heading: string; initialQuestion?: QuestionResponse; onRemove?: () => void
}) {
  const validateResponse = useCallback((question: QuestionResponse, expectedId?: string) =>
    validateExamQuestion(question, organizationId, ownerId, expectedId), [organizationId, ownerId])
  const editor = useQuestionEditor({
    questionId, creationOrganizationId: organizationId, validateResponse,
    initial: initialQuestion && validateResponse(initialQuestion)
      ? { question: initialQuestion, draft: draftFromQuestion(initialQuestion), images: new Map(), uploadFailure: null } : null,
    writeLocked: !allowed || waiting, onOrganizationSuspended: onSuspended,
  })
  const { images, draft, question, saving } = editor
  const [confirmReload, setConfirmReload] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [confirmCreate, setConfirmCreate] = useState<'bank' | 'combined' | null>(null)
  const [confirmSelection, setConfirmSelection] = useState<'create' | 'add' | null>(null)
  const associateLatest = useRef(associate)
  useLayoutEffect(() => { associateLatest.current = associate }, [associate])
  const uncertain = editor.saveOutcomeUnknown || editor.saveError?.status === 408
  const protect = editor.dirty || editor.saving || editor.hasNewerEdits || images.upload.uploading || Boolean(images.upload.failure) || uncertain
  const pending = editor.pendingSave
  const confirmedId = question?.id
  const selected = question && ids.some((id) => id.toLowerCase() === question.id.toLowerCase())
  const associated = question && savedIds.some((id) => id.toLowerCase() === question.id.toLowerCase())
  const currentAssociation = association?.question.id === question?.id ? association : null
  const adding = currentAssociation?.status === 'adding'
  const canStage = Boolean(question && !questionId && !selected && !editor.readOnly && !editor.dirty && !editor.saving &&
    !images.upload.uploading && !images.upload.failure && !uncertain && !adding)

  useLayoutEffect(() => {
    reportWork({ protect, uncertain, pending, saving, confirmedId })
  }, [confirmedId, pending, protect, reportWork, saving, uncertain])
  useLayoutEffect(() => () => reportWork(null), [reportWork])

  async function save() {
    if (!allowed || waiting || leaving.current || pending.current) return
    try {
      const saved = await editor.save({ notify: Boolean(question) })
      if (saved) rememberQuestion(saved)
    } finally {
      finishWrite()
    }
  }

  async function saveAndAdd() {
    if (!allowed || waiting || leaving.current || pending.current || images.upload.isPending() || question) return
    const consentedIds = beginAssociation(true)
    if (!consentedIds) return
    const saved = await editor.save({ notify: false })
    associateLatest.current(saved, consentedIds)
  }

  function addSavedQuestion() {
    if (!question || associated || !canAssociate || !canAddSavedQuestion()) return
    const consentedIds = beginAssociation(false)
    if (consentedIds) associate(question, consentedIds)
  }

  function canAddSavedQuestion() {
    return !editor.readOnly && !editor.dirty && !pending.current && !images.upload.isPending() &&
      !images.upload.failure && !uncertain && !leaving.current && !adding
  }

  function requestAssociation(kind: 'create' | 'add') {
    if (!canAssociate) return
    if (selectionDirty) setConfirmSelection(kind)
    else if (kind === 'create') void saveAndAdd()
    else addSavedQuestion()
  }

  function requestSave(mode: 'bank' | 'combined') {
    if (!question && uncertain) setConfirmCreate(mode)
    else if (mode === 'combined') requestAssociation('create')
    else void save()
  }

  function requestReload() {
    if (pending.current || leaving.current) return
    if (protect) setConfirmReload(true)
    else editor.reload()
  }

  if (!allowed || waiting) return <>
    {!waiting && currentAssociation?.status === 'failed' &&
      <Notice tone="warning" title="Question saved, but couldn't be added to the Exam." />}
    <Notice title="Question authoring unavailable">
      {editor.suspensionMessage ?? (lockReason || 'Question editing requires access to the Exam and its organization.')}
    </Notice>
  </>

  return (
    <>
      {editor.loading && <p role="status" className="flex items-center gap-2 text-meta text-muted"><Spinner /> Loading question…</p>}
      {editor.loadError && editor.loadError.status !== 401 && <Notice tone="error" title="Question unavailable"
        action={<Button onClick={requestReload}>Retry loading</Button>}>This question could not be opened for this Exam.</Notice>}
      {editor.archived && <Notice title="Archived question">You can view this question, but editing is disabled.</Notice>}
      {editor.saveError && editor.showSaveError && (
        <Notice tone="error" title={uncertain ? 'Question save outcome unknown' : "Couldn't save the question"}
          action={questionId && (editor.conflict || editor.accessLost || uncertain)
            ? <Button onClick={requestReload}>Reload question</Button> : undefined}>
          {editor.saveError.message}
          {!question && uncertain && <p>Creating it again could produce a duplicate in the Question Bank.</p>}
          {Object.entries(editor.fieldErrors).filter(([key]) => !(key in editor.errors)).map(([key, messages]) =>
            <p key={key}>{messages.join(' ')}</p>)}
        </Notice>
      )}
      {creating && <p role="status" className="flex items-center gap-2 text-meta text-muted"><Spinner /> Saving Question…</p>}
      {adding && <p role="status" className="flex items-center gap-2 text-meta text-muted"><Spinner /> Question saved; adding to Exam…</p>}
      {currentAssociation?.status === 'added' && associated &&
        <Notice tone="success" title="Question added to Exam" />}
      {currentAssociation?.status === 'uncertain' &&
        <Notice tone="warning" title="Exam association needs verification">
          The Question is saved. Check the saved selection before trying to add it again.
        </Notice>}
      {question && (!questionId || currentAssociation?.status === 'failed') && !associated && !adding && currentAssociation?.status !== 'uncertain' &&
        <Notice tone={currentAssociation?.status === 'failed' ? 'warning' : 'success'}
          title={currentAssociation?.status === 'failed'
            ? "Question saved, but couldn't be added to the Exam." : 'Question saved to the Question Bank'}
          action={<div className="flex flex-wrap gap-2">
            <Button disabled={!canAssociate || !canAddSavedQuestion()} onClick={() => requestAssociation('add')}>
              {currentAssociation?.status === 'failed' ? 'Retry adding to Exam' : 'Add to Exam'}
            </Button>
            {!questionId && !currentAssociation && <Button disabled={!canStage} onClick={() => {
              if (canStage && !pending.current && !images.upload.isPending() && !leaving.current) stageQuestion(question)
            }}>Stage for Exam selection</Button>}
          </div>}>
          {selected ? 'This Question is in the proposed Exam selection. It has not been added to the saved Exam.'
            : 'This Question is saved to the bank only.'}
        </Notice>}
      {!editor.loading && !editor.loadError && !editor.accessLost && draft && (
        <Panel title={heading} className="grow"
          actions={<IconButton icon="eye" label="Preview as student" onClick={editor.openPreview} />}>
          <QuestionForm key={questionId} draft={draft} errors={editor.errors} readOnly={editor.readOnly} saving={saving}
            startAction={selected && onRemove && (
              <Button variant="danger" aria-haspopup="dialog" disabled={images.upload.uploading}
                onClick={() => { if (!pending.current && !images.upload.isPending()) setConfirmRemove(true) }}>
                Remove from exam
              </Button>
            )}
            saveDisabled={editor.saveDisabled || adding || creating} primaryDisabled={!question && !canAssociate}
            submitLabel={question || questionId ? 'Save question' : 'Save & add to Exam'}
            alternateSave={!question && !questionId ? { label: 'Save to bank only', onSave: () => requestSave('bank') } : undefined}
            onChange={editor.changeDraft} onSave={() => requestSave(question || questionId ? 'bank' : 'combined')}
            imageField={<QuestionImageField savedId={images.savedId} draftId={images.draftId} saved={images.saved} staged={images.staged}
              upload={images.upload} readOnly={editor.readOnly} onChange={images.onChange}
              errors={[...new Set([...(editor.errors.imageFileId ?? []), ...(editor.errors.fileId ?? [])])]} />} />
        </Panel>
      )}
      <QuestionPreviewDialog question={editor.preview} onClose={editor.closePreview} onImageError={editor.onPreviewImageError} />
      <ConfirmDialog open={confirmRemove && Boolean(selected && onRemove)} title="Remove from exam?"
        body={<>
          <p>The question will stay in the Question Bank. Save the Exam draft to apply the selection change.</p>
          {protect && <p className="mt-2">Unsaved edits to this question will be discarded.</p>}
        </>}
        confirmLabel={protect ? 'Discard edits and remove' : 'Remove from exam'} cancelLabel="Keep editing" danger
        onClose={() => setConfirmRemove(false)} onConfirm={() => {
          if (!pending.current && !images.upload.isPending() && selected) onRemove?.()
        }} />
      <ConfirmDialog open={confirmCreate !== null} title="Try creating another Question?"
        body="The previous request may already have created the Question. Continuing could create a duplicate."
        confirmLabel="Create anyway" onClose={() => setConfirmCreate(null)} onConfirm={() => {
          if (confirmCreate === 'combined') requestAssociation('create')
          else void save()
        }} />
      <ConfirmDialog open={confirmSelection !== null} title="Save pending Exam selection changes?"
        body="Adding this Question will also save your current pending changes to the Exam selection, including order and removals."
        confirmLabel="Save selection and add" cancelLabel="Keep editing" onClose={() => setConfirmSelection(null)}
        onConfirm={() => {
          if (confirmSelection === 'create') void saveAndAdd()
          else if (confirmSelection === 'add') addSavedQuestion()
        }} />
      <ConfirmDialog open={confirmReload} title="Reload the saved question?"
        body="Unsaved Question edits will be discarded once the saved Question loads."
        confirmLabel="Discard and reload" cancelLabel="Keep editing" danger
        onClose={() => setConfirmReload(false)} onConfirm={editor.reload} />
    </>
  )
}
