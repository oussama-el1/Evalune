import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link, matchPath } from 'react-router'
import type { MembershipRole, QuestionResponse } from '@evalune/contracts'
import { Button, ConfirmDialog, Field, Icon, IconButton, Input, Notice, Panel, cx } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { LinkButton } from '@/components/LinkButton'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import { replaceDraftExamSelection } from './draft-exam-api'
import { ExamBuilderFooter, examSaveIntent } from './ExamBuilderFooter'
import { ExamBuilderLayout, ExamHydrationFeedback, hydrationAccessLost } from './ExamBuilderLayout'
import { ExamEditorLeaveDialog, useExamEditorNavigation } from './exam-editor-navigation'
import type { ExamDraftSnapshot, PersistedExamEditor } from './exam-hydration'
import { questionIdPattern, questionTypeLabels, readSelectionQuestion, sameQuestionOrder, useSelectionQuestionDetails } from './exam-question-selection'
import { useQuestionReorder } from './use-question-reorder'
import { ExamQuestionDropMarker, ExamQuestionReorderHandle } from './ExamQuestionReorderHandle'
import { examStepPath, examStepPattern } from './exam-builder-steps'
import { ExamManualQuestionsPage, type QuestionAssociation, type QuestionWork, validateExamQuestion } from './ExamManualQuestionsPage'
import { ExamQuestionBankPicker } from './ExamQuestionBankPicker'

const emptySelection: readonly string[] = []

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
  | { kind: 'save'; key: symbol; intent: 'draft' | 'next'; submitted: readonly string[]; association?: true }
  | { kind: 'recover'; key: symbol }

type BankPickerScope = {
  examId: string
  organizationId: string
  userId: string
  membershipRole: MembershipRole
  authentication: ReturnType<typeof getAuthenticationGeneration>
}

export function ExamQuestionWorkflow({ examId, step, hydration }: {
  examId: string
  step: 'source' | 'manual'
  hydration: PersistedExamEditor
}) {
  const toast = useToast()
  const { state: session } = useSession()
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
  const associationPending = useRef(false)
  const [creating, setCreating] = useState(false)
  const [association, setAssociation] = useState<QuestionAssociation | null>(null)
  const [saveError, setSaveError] = useState('')
  const [locked, setLocked] = useState('')
  const [recovery, setRecovery] = useState<Recovery | null>(null)
  const [bankPicker, setBankPicker] = useState<BankPickerScope | null>(null)
  const [bankOpenMessage, setBankOpenMessage] = useState('')
  const snapshot = hydration.state.status === 'ready' ? hydration.state.snapshot : null
  const loadFailure = hydration.state.status === 'error' ? hydration.state.failure : null
  const dirty = Boolean(editor && !sameQuestionOrder(editor.saved, editor.draft))
  const submittedForRecovery = recovery?.kind === 'uncertain' || recovery?.kind === 'review' ? recovery.submitted : undefined
  const uncertain = submittedForRecovery !== undefined
  const [questionWork, setQuestionWork] = useState<QuestionWork | null>(null)
  const reportQuestionWork = useCallback((work: QuestionWork | null) => setQuestionWork(work), [])
  const questionProtected = step === 'manual' && Boolean(questionWork?.protect)
  const staysInWorkflow = (pathname: string) =>
    matchPath(examStepPattern(step === 'source' ? 'manual' : 'source'), pathname)?.params.examId === examId
  const navigation = useExamEditorNavigation({
    examId, step, protect: dirty || saving || checking || uncertain || questionProtected || creating || association?.status === 'adding', pending, reviewAfterSave: confirmClear,
    allowWhenProtected: (pathname) => !questionProtected && staysInWorkflow(pathname),
    hasOtherPendingWrite: () => step === 'manual' && Boolean(questionWork?.pending.current || associationPending.current),
  })
  const proposedIds = editor?.draft ?? emptySelection
  const metadataIds = recovery?.kind === 'review'
    ? [...proposedIds, ...recovery.snapshot.questionIds, ...(recovery.submitted ?? emptySelection)]
    : proposedIds
  const metadata = useSelectionQuestionDetails(metadataIds, editor?.exam.organizationId)
  const isArchived = (id: string) => {
    const details = metadata.details.get(id.toLowerCase())
    return details?.status === 'available' && details.question.archived
  }
  const archived = editor?.draft.some(isArchived)
  const readOnly = Boolean(locked) || hydrationAccessLost(loadFailure)
  const saveBlocked = checking || adding || hydration.state.status === 'loading' || Boolean(loadFailure || recovery) || readOnly
  const editDisabled = readOnly || (checking && !associationPending.current) || navigation.waiting
  const [reorderStatus, setReorderStatus] = useState('')
  const reorderHint = useId()
  const reorder = useQuestionReorder(proposedIds, editDisabled || step !== 'source', (id, target) => move(id, target.id, target.edge))

  if (!editor && snapshot) {
    setEditor({ exam: snapshot.exam, saved: snapshot.questionIds, version: snapshot.updatedAt, draft: snapshot.questionIds })
  }

  useEffect(() => () => addRequest.current?.abort(), [])

  function startCheck(kind: 'recover' | 'initial') {
    if (check.current || pending.current || associationPending.current || navigation.acceptedLeave.current) return
    if (kind === 'recover') {
      check.current = { kind: 'recover', key: hydration.retry() }
      setChecking(true)
    } else hydration.retry()
  }

  function finishAssociation(status: QuestionAssociation['status']) {
    associationPending.current = false
    if (navigation.mounted.current) {
      setCreating(false)
      setAssociation((current) => current && { ...current, status })
    }
    navigation.finishWrite()
  }

  useEffect(() => {
    const request = check.current
    if (request?.kind === 'save' && step !== (request.association ? 'manual' : 'source')) {
      check.current = null
      setChecking(false)
      if (request.association) finishAssociation('failed')
      return
    }
    // A save can consume only the paired read it started, even if a previous pair was ready.
    if (!request || request.key !== hydration.readKey ||
      (hydration.state.status !== 'ready' && hydration.state.status !== 'error')) return
    // Let the teacher resolve a navigation prompt before starting the second mutation.
    if (request.kind === 'save' && request.association && navigation.blocked) return
    check.current = null
    setChecking(false)
    const failAssociation = () => {
      if (request.kind === 'save' && request.association) finishAssociation('failed')
    }
    if (!editor || !navigation.mounted.current || navigation.acceptedLeave.current || hydration.state.status === 'error') {
      failAssociation()
      return
    }

    const latest = hydration.state.snapshot
    const lastSeenVersion = recovery?.kind === 'review' ? recovery.snapshot.updatedAt : editor.version
    if (latest.exam.organizationId !== editor.exam.organizationId || Date.parse(latest.updatedAt) < Date.parse(lastSeenVersion)) {
      setSaveError('The server returned older or inconsistent Exam data. Try checking the saved selection again.')
      failAssociation()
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
      failAssociation()
      return
    }
    const includesArchived = request.submitted.some(isArchived)
    if (navigation.blocked || includesArchived) {
      if (request.association && includesArchived) {
        setSaveError('Remove archived questions from the proposed selection before retrying.')
      }
      failAssociation()
      return
    }
    setEditor((current) => current && { ...current, exam: latest.exam, version: latest.updatedAt })
    if (request.association && sameQuestionOrder(request.submitted, latest.questionIds)) {
      finishAssociation('added')
      return
    }
    void saveSelection(request, latest.updatedAt)

    async function saveSelection(operation: Extract<Check, { kind: 'save' }>, version: string) {
      pending.current = true
      setSaving(true)
      let associationResult: QuestionAssociation['status'] = 'failed'
      try {
        const result = await hydration.write(() => replaceDraftExamSelection(examId, operation.submitted, version))
        if (!navigation.mounted.current) return
        setEditor((current) => current && {
          ...current, saved: result.questionIds, version: result.updatedAt,
          draft: sameQuestionOrder(current.draft, operation.submitted) ? result.questionIds : current.draft,
        })
        associationResult = 'added'
        if (!operation.association && !navigation.acceptedLeave.current) {
          toast.show({ tone: 'success', title: 'Question selection saved' })
          if (operation.intent === 'next') navigation.requestAdvance('saved')
        }
      } catch (error) {
        if (!navigation.mounted.current) return
        if (!(error instanceof ApiError) || error.status === 0 || error.status === 408 || error.status >= 500) {
          associationResult = 'uncertain'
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
        if (operation.association) finishAssociation(associationResult)
        else navigation.finishWrite()
      }
    }
  }, [archived, editor, examId, hydration, metadata, navigation, recovery, step, submittedForRecovery, toast])

  function editSelection(update: (ids: readonly string[]) => readonly string[]) {
    if (editDisabled || (check.current && !associationPending.current) || navigation.acceptedLeave.current) return false
    setEditor((current) => current && { ...current, draft: update(current.draft) })
    setSaveError('')
    return true
  }

  function removeFromSelection(id: string) {
    return editSelection((ids) => ids.filter((selected) => selected !== id))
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
    if (association && latest.questionIds.some((id) => id.toLowerCase() === association.question.id.toLowerCase())) {
      setAssociation({ ...association, status: 'added' })
    } else if (association?.status === 'uncertain') {
      setAssociation({ ...association, status: 'failed' })
    }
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
    startSelectionSave([...editor.draft], intent)
  }

  function startSelectionSave(submitted: readonly string[], intent: 'draft' | 'next', association?: true) {
    check.current = { kind: 'save', key: hydration.retry(), intent, submitted, association }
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

  const organizationId = editor?.exam.organizationId
  const teacher = session.status === 'signed-in' ? session.session.user : null
  const member = session.status === 'signed-in'
    ? session.session.organizations.find((org) => org.id === organizationId && (org.role === 'owner' || org.role === 'member'))
    : undefined
  // Retain the verified scope across this editor's own association refresh and PUT.
  const scopeVerified = snapshot
    ? snapshot.exam.id.toLowerCase() === examId.toLowerCase() && snapshot.exam.organizationId === organizationId
    : Boolean(editor && association)
  const canReadDetails = Boolean(scopeVerified && organizationId && questionIdPattern.test(organizationId) &&
    teacher?.role === 'teacher' && member)
  const canAuthor = canReadDetails && !readOnly
  const canAssociate = canAuthor && !recovery && !checking && !saving && !creating && !navigation.waiting
  const combinedPending = creating || association?.status === 'adding'
  const requiresSelectionSave = dirty || Boolean(recovery)

  const authentication = getAuthenticationGeneration()
  const bankReady = Boolean(snapshot && scopeVerified)
  const bankBusy = checking || saving || adding || combinedPending || confirmClear || navigation.blocked ||
    navigation.waiting || bankOperationPending()
  const bankUnavailable = bankUnavailableReason()
  const bankAvailable = step === 'source' && !bankUnavailable
  const bankDisabledReason = bankUnavailable ||
    (hydration.state.status === 'loading' ? 'Checking the draft before opening the Question Bank.'
      : snapshot && !bankReady ? 'The verified draft does not match this exam’s organization.'
        : !bankReady && hydration.state.status !== 'invalidated' ? 'Verify the draft before browsing the Question Bank.' : '')
  const canOpenBank = bankAvailable && !bankDisabledReason
  const showBank = Boolean(bankPicker && bankAvailable && bankPicker.examId === examId && bankPicker.organizationId === organizationId &&
    bankPicker.userId === teacher?.id && bankPicker.membershipRole === member?.role && bankPicker.authentication === authentication &&
    hydration.state.status !== 'invalidated' && (!snapshot || bankReady))

  useEffect(() => {
    if (bankPicker && !showBank) setBankPicker(null)
  }, [bankPicker, showBank])

  function bankOperationPending() {
    return Boolean(check.current || pending.current || addRequest.current || associationPending.current || navigation.acceptedLeave.current)
  }

  function bankUnavailableReason() {
    if (readOnly) return 'Unavailable while this Exam is read-only.'
    if (teacher?.role !== 'teacher' || authentication.ended) return 'Sign in as a teacher to browse the Question Bank.'
    if (!member) return 'You need access to this exam’s organization.'
    if (!editor || editor.exam.id.toLowerCase() !== examId.toLowerCase() || editor.exam.status !== 'draft' ||
      !organizationId || !questionIdPattern.test(organizationId)) return 'An editable draft is required to browse the Question Bank.'
    if (recovery) return 'Review the saved selection before browsing the Question Bank.'
    if (bankBusy) return 'Finish the current exam action before browsing the Question Bank.'
    return ''
  }

  function openQuestionBank() {
    if (authentication !== getAuthenticationGeneration()) {
      setBankOpenMessage('Your session changed. Wait for the draft to reload before trying again.')
      return
    }
    if (bankOperationPending()) {
      setBankOpenMessage('Finish the current exam action before browsing the Question Bank.')
      return
    }
    if (!canOpenBank || !organizationId || !teacher || !member) return
    setBankOpenMessage('')
    if (!bankReady) hydration.retry()
    setBankPicker({ examId, organizationId, userId: teacher.id, membershipRole: member.role, authentication })
  }

  function appendFromBank(ids: readonly string[]) {
    if (!showBank || !bankReady || bankOperationPending() || bankPicker?.authentication !== getAuthenticationGeneration()) return
    editSelection((current) => {
      const seen = new Set(current.map((id) => id.toLowerCase()))
      const additions: string[] = []
      for (const value of ids) {
        const id = value.toLowerCase()
        if (!questionIdPattern.test(id) || seen.has(id)) continue
        seen.add(id)
        additions.push(id)
      }
      return additions.length ? [...current, ...additions] : current
    })
    setBankPicker(null)
  }

  function rememberQuestion(question: QuestionResponse) {
    setAssociation((current) => current?.question.id === question.id ? { ...current, question } : current)
    metadata.remember(question.id.toLowerCase(), {
      text: question.text, type: question.type, points: question.points, archived: question.archivedAt !== null, ownerId: question.ownerId,
    })
  }

  function stageQuestion(question: QuestionResponse) {
    if (!canAuthor || !organizationId || !teacher || editDisabled || navigation.acceptedLeave.current ||
      !validateExamQuestion(question, organizationId, teacher.id) || question.archivedAt !== null) return
    const id = question.id.toLowerCase()
    if (proposedIds.some((selected) => selected.toLowerCase() === id)) return
    rememberQuestion(question)
    editSelection((ids) => ids.some((selected) => selected.toLowerCase() === id) ? ids : [...ids, id])
  }

  function beginAssociation(creatingQuestion: boolean) {
    if (step !== 'manual' || !editor || !canAssociate || associationPending.current || check.current || pending.current ||
      navigation.acceptedLeave.current || addRequest.current) return null
    associationPending.current = true
    if (creatingQuestion) setCreating(true)
    return [...editor.draft]
  }

  function associate(question: QuestionResponse | undefined, consentedIds: readonly string[]) {
    if (!navigation.mounted.current) return
    setCreating(false)
    if (!question) {
      associationPending.current = false
      navigation.finishWrite()
      return
    }
    if (!editor || !teacher || !organizationId || !validateExamQuestion(question, organizationId, teacher.id) ||
      question.archivedAt !== null) {
      associationPending.current = false
      navigation.finishWrite()
      return
    }
    rememberQuestion(question)
    const id = question.id.toLowerCase()
    const contains = (ids: readonly string[]) => ids.some((selected) => selected.toLowerCase() === id)
    if (navigation.acceptedLeave.current || readOnly) {
      setAssociation({ question, status: 'failed' })
      finishAssociation('failed')
      return
    }
    if (contains(editor.saved) && !contains(consentedIds)) {
      // The proposed removal of an already associated Question takes precedence.
      setAssociation({ question, status: 'failed' })
      setSaveError('This Question is still in the saved selection and was removed from your proposal. Review the selection first.')
      finishAssociation('failed')
      return
    }
    const submitted = contains(consentedIds) ? consentedIds : [...consentedIds, id]
    setAssociation({ question, status: 'adding' })
    setEditor((current) => {
      if (!current || contains(current.draft)) return current
      // A deliberate removal during POST wins over the earlier proposal.
      if (contains(consentedIds)) return current
      return { ...current, draft: [...current.draft, id] }
    })
    setSaveError('')
    startSelectionSave(submitted, 'draft', true)
  }

  if (step === 'manual') {
    const internal = Boolean(navigation.blockedPath && staysInWorkflow(navigation.blockedPath))
    const losingSelection = requiresSelectionSave && !internal
    return (
      <ExamBuilderLayout examId={examId} step={step} saved={editor?.exam ?? null}
        title={editor?.exam.title ?? 'Question editor'} dirty={dirty || questionProtected}>
        <div className="space-y-4">
          <ExamHydrationFeedback state={hydration.state} retry={() => startCheck('initial')} hasSaved={Boolean(editor)} />
          {saveError && <Notice tone="error" title="Could not save question selection">{saveError}</Notice>}
          {recovery && <Notice title="Review the saved selection"
            action={<LinkButton to={examStepPath(examId, 'source')}>Review Exam selection</LinkButton>}>
            Check or reconcile the current saved order in Add questions before retrying.
          </Notice>}
          {organizationId && teacher && (
            <ExamManualQuestionsPage key={`${organizationId}:${teacher.id}`} organizationId={organizationId} ownerId={teacher.id} allowed={canAuthor}
              waiting={navigation.waiting} lockReason={locked} ids={proposedIds} questionDetails={metadata.details}
              canReadDetails={canReadDetails} reorderStatus={reorderStatus} move={move} stageQuestion={stageQuestion}
              removeFromSelection={editDisabled || combinedPending ? undefined : removeFromSelection}
              rememberQuestion={rememberQuestion} reportWork={reportQuestionWork} finishWrite={navigation.finishWrite}
              leaving={navigation.acceptedLeave} onSuspended={setLocked} creating={creating}
              association={association} canAssociate={canAssociate} selectionDirty={dirty} beginAssociation={beginAssociation}
              associate={associate} savedIds={editor?.saved ?? emptySelection} />
          )}
          <div className="flex flex-wrap gap-2 border-t border-line pt-5">
            <LinkButton to={examStepPath(examId, 'source')}>Back to Add questions</LinkButton>
            {requiresSelectionSave
              ? <span className="self-center text-meta text-muted">Save the selection in Add questions before continuing.</span>
              : canAuthor && !loadFailure && !combinedPending && !questionProtected && !navigation.waiting && <LinkButton variant="primary" to={examStepPath(examId, 'schedule')}>Continue to Schedule</LinkButton>}
          </div>
        </div>
        <ExamEditorLeaveDialog step={step} title="Leave question editor?" navigation={navigation} uncertain={false}
          body={`${questionProtected ? 'Unsaved Question edits will be discarded. ' : ''}${losingSelection
            ? 'Unsaved Exam selection changes will be lost. ' : internal ? 'Your Exam selection will be kept. ' : ''}${questionWork?.uncertain
            ? 'The last Question save may already have reached the server.' : (questionWork?.pending.current || associationPending.current) ? 'Departure will wait for the current save to finish.' : ''}`.trim()} />
      </ExamBuilderLayout>
    )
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
            <QuestionAcquisitionMethods examId={examId} canOpenBank={canOpenBank}
              bankDisabledReason={bankDisabledReason} onOpenBank={openQuestionBank} />
            {bankOpenMessage && !bankDisabledReason && <p role="status" className="text-meta text-muted">{bankOpenMessage}</p>}
            <Panel title="Add by Question ID">
              <form noValidate onSubmit={(event) => void addQuestion(event)} className="max-w-lg space-y-3">
                <Field label="Question ID" hint="If you already know the ID, enter it to add a Question from this Exam’s organization." error={candidateError || undefined}>
                  <Input value={candidate} onChange={(event) => { setCandidate(event.target.value); setCandidateError('') }}
                    disabled={editDisabled || adding || saving} autoCapitalize="none" spellCheck={false} />
                </Field>
                <Button type="submit" size="sm" disabled={editDisabled || saving} loading={adding}>Add question</Button>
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
                          {drop && <ExamQuestionDropMarker edge={drop} />}
                          <ExamQuestionReorderHandle ids={proposedIds} index={index} disabled={editDisabled}
                            hint={reorderHint} reorder={reorder} move={move} />
                          <span className="pt-1.5 font-mono text-meta text-muted">{index + 1}.</span>
                          <div className="min-w-0 space-y-0.5 wrap-anywhere">
                            <p className="line-clamp-2 text-body">{details?.text ?? id}</p>
                            <p className="text-meta text-muted">{details ? `${questionTypeLabels[details.type]} · ${details.points} pt${details.archived ? ' · Archived' : ''}`
                              : entry ? 'Question details unavailable' : 'Loading question details…'}</p>
                            {entry?.status === 'unavailable' && <Button size="sm" aria-label={`Retry details for ${label}`}
                              onClick={() => metadata.retry(id.toLowerCase())}>Retry details</Button>}
                          </div>
                          <IconButton icon="trash" tone="danger" size="sm" label={`Remove ${label} from Exam`} disabled={editDisabled}
                            className="focus-visible:outline-2 focus-visible:outline-ever"
                            onClick={() => removeFromSelection(id)} />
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
      {/* Keep the native Dialog mounted closed so Strict Mode cannot replay its opening effect. */}
      <ExamQuestionBankPicker open={showBank} organizationId={showBank && bankReady ? organizationId : undefined}
        organizationName={member?.name ?? ''} proposedIds={proposedIds} onClose={() => setBankPicker(null)} onAppend={appendFromBank}
        scopeFeedback={<ExamHydrationFeedback state={hydration.state} retry={() => startCheck('initial')} hasSaved={Boolean(editor)} />} />
      <ConfirmDialog open={confirmClear} title="Clear the question selection?" confirmLabel="Clear selection"
        body="This removes every question from the proposed Exam selection. Save the draft to apply it."
        onClose={() => setConfirmClear(false)} onConfirm={() => { editSelection(() => []) }} danger />
      <ExamEditorLeaveDialog step="source" title="Leave question selection?" navigation={navigation} uncertain={saving || uncertain}
        body={navigation.blockedPath && staysInWorkflow(navigation.blockedPath)
          ? 'Your selection proposal will be kept. The current selection save must finish before opening the Question editor.'
          : undefined} />
    </ExamBuilderLayout>
  )
}

function QuestionAcquisitionMethods({ examId, canOpenBank, bankDisabledReason, onOpenBank }: {
  examId: string
  canOpenBank: boolean
  bankDisabledReason: string
  onOpenBank: () => void
}) {
  const id = useId()
  const methods = [
    { title: 'Import DOCX', icon: 'file', description: 'Import questions from a Word document.', to: `${examStepPath(examId, 'upload')}?format=docx`, action: 'Upload a file' },
    { title: 'Import CSV', icon: 'list', description: 'Import questions from a spreadsheet saved as CSV.', to: `${examStepPath(examId, 'upload')}?format=csv`, action: 'Upload a file' },
    { title: 'Create manually', icon: 'edit', description: 'Write single-choice, multiple-choice, and short-answer questions.', to: examStepPath(examId, 'manual'), action: 'Open editor' },
    { title: 'Add from Question Bank', icon: 'bank', description: 'Reuse your own questions from this organization.' },
  ] as const

  return (
    <Panel title="How do you want to add questions?" className="@container">
      <ul aria-label="Question acquisition methods" className="grid gap-3 @min-[34rem]:grid-cols-2">
        {methods.map((method) => {
          const titleId = `${id}-${method.icon}`
          const descriptionId = `${titleId}-description`
          const content = (
            <>
              <Icon name={method.icon} size={20} className={'to' in method || (method.icon === 'bank' && canOpenBank) ? 'text-ever' : 'text-muted'} />
              <h3 id={titleId} className="mt-2 text-body font-semibold text-ink">{method.title}</h3>
              <p id={descriptionId} className="text-meta text-muted">{method.description}</p>
            </>
          )

          return (
            <li key={method.icon} className="min-w-0">
              {'to' in method ? (
                <Link to={method.to} aria-labelledby={titleId} aria-describedby={descriptionId}
                  className="flex h-full flex-col items-start rounded-lg border border-ever/35 bg-ever-50 p-4 transition-colors hover:border-ever hover:bg-ever-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ever">
                  {content}
                  <span aria-hidden="true" className="mt-auto inline-flex items-center gap-1 pt-2 text-meta font-medium text-ever">
                    {method.action} <Icon name="chevronR" size={14} />
                  </span>
                </Link>
              ) : (
                <div className="flex h-full flex-col items-start rounded-lg border border-line bg-surface-2 p-4">
                  {content}
                  {method.icon === 'bank' ? (
                    <div className="mt-auto pt-2">
                      <Button size="sm" aria-labelledby={titleId} aria-haspopup="dialog"
                        aria-describedby={bankDisabledReason ? `${descriptionId} ${titleId}-disabled` : descriptionId}
                        disabled={!canOpenBank} onClick={onOpenBank}>Browse questions</Button>
                      {bankDisabledReason && <p id={`${titleId}-disabled`} className="mt-1 text-meta text-muted">{bankDisabledReason}</p>}
                    </div>
                  ) : null}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Panel>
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
