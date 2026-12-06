import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import type { CreateDraftExamResponse, UserOrganization } from '@evalune/contracts'
import { Button, ConfirmDialog, Notice } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { useToast } from '@/components/toast/ToastProvider'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { ExamBasicsForm } from './ExamBasicsForm'
import { ExamBuilderFooter, examSaveIntent } from './ExamBuilderFooter'
import { ExamBuilderLayout, ExamHydrationFeedback, hydrationAccessLost } from './ExamBuilderLayout'
import { classifyDraftSaveFailure, createDraftExam, updateDraftBasics, type DraftSaveFailure } from './draft-exam-api'
import {
  createExamRequest, currentBasicsErrors, emptyBasics, examBasics, patchExamRequest, rebaseBasics, validateBasics,
  type BasicsDraft,
} from './exam-draft'
import type { PersistedExamEditor } from './exam-hydration'
import { examStepPath } from './exam-builder-steps'
import { ExamEditorLeaveDialog, useExamEditorNavigation } from './exam-editor-navigation'

export type SavedBasics = { saved: CreateDraftExamResponse; draft: BasicsDraft }

type ExamBasicsEditorProps =
  | { examId?: undefined; initial?: undefined; onCreated: (result: SavedBasics) => void; hydration?: undefined }
  | { examId: string; initial: SavedBasics | null; onCreated?: undefined; hydration: PersistedExamEditor }

export function ExamBasicsEditor({ examId, initial, onCreated, hydration }: ExamBasicsEditorProps) {
  const navigate = useNavigate()
  const toast = useToast()
  const currentOrganization = useCurrentOrganization()
  const { state: session } = useSession()
  const [pinnedOrganization, setPinnedOrganization] = useState<UserOrganization | null>(null)
  const creationOrganization = pinnedOrganization ?? currentOrganization
  const [editor, setEditor] = useState(() => ({
    saved: initial?.saved ?? null,
    draft: initial?.draft ?? emptyBasics,
    failure: null as DraftSaveFailure<BasicsDraft> | null,
    lastHydratedExam: null as Readonly<CreateDraftExamResponse> | null,
  }))
  const { draft, saved, failure } = editor
  const loading = hydration?.state.status === 'loading'
  const loadFailure = hydration?.state.status === 'error' ? hydration.state.failure : null
  const [saving, setSaving] = useState(false)
  const [attemptedSubmit, setAttemptedSubmit] = useState(false)
  const [validationFeedback, setValidationFeedback] = useState<'client' | 'server' | null>(null)
  const [confirmRetry, setConfirmRetry] = useState(false)
  const [uncertainCreate, setUncertainCreate] = useState(false)
  const pending = useRef(false)
  const creationConfirmed = useRef(false)
  const canonical = useRef<string | null>(null)

  const patch = patchExamRequest(draft, saved ?? emptyBasics)
  const dirty = Object.keys(patch).length > 0
  const uncertain = uncertainCreate || failure?.kind === 'uncertain'
  const protect = dirty || saving || uncertain
  const needsRefresh = Boolean(examId && (uncertain || failure?.kind === 'conflict'))
  const readOnly = failure?.kind === 'locked' || hydrationAccessLost(loadFailure)
  const saveBlocked = loading || Boolean(loadFailure) || readOnly || needsRefresh || (examId ? !saved : !creationOrganization || Boolean(saved))
  const clientErrors = attemptedSubmit ? validateBasics(draft) : {}
  const serverErrors = failure ? currentBasicsErrors(failure.fieldErrors, failure.submitted, draft) : {}
  const errors = { ...serverErrors, ...clientErrors }
  const genericFailure = failure && failure.kind !== 'uncertain' && (Object.keys(failure.fieldErrors).length === 0 ||
    Object.keys(failure.fieldErrors).some((field) => !Object.hasOwn(draft, field)))
  const showValidationSummary = validationFeedback === 'client' ? Boolean(clientErrors.title)
    : validationFeedback === 'server' && !genericFailure && Object.keys(serverErrors).length > 0
  const organizationName = saved
    ? (session.status === 'signed-in' ? session.session.organizations.find(({ id }) => id === saved.organizationId)?.name : undefined) ?? 'Exam organization'
    : creationOrganization?.name ?? 'No organization selected'

  const navigation = useExamEditorNavigation({ examId, step: 'basics', protect, pending, canonical })
  const { mounted, acceptedLeave } = navigation

  if (hydration?.state.status === 'ready' && hydration.state.snapshot.exam !== editor.lastHydratedExam) {
    // Install each accepted pair before its controls become actionable.
    const snapshot = hydration.state.snapshot
    const latest = examBasics(snapshot.exam)
    let rebased = saved ? rebaseBasics(latest, examBasics(saved), draft) : latest
    if (failure?.kind === 'uncertain') {
      // An uncertain PATCH may have saved submitted fields that were later changed back locally.
      rebased = rebaseBasics(rebased, failure.submitted, draft)
    }
    setEditor({ saved: snapshot.exam, draft: rebased, failure: null, lastHydratedExam: snapshot.exam })
  }

  useEffect(() => {
    if (!onCreated || !saved || canonical.current || acceptedLeave.current) return
    const path = examStepPath(saved.id, 'basics')
    canonical.current = path
    onCreated({ saved, draft })
    void navigate(path, { replace: true })
  }, [acceptedLeave, draft, navigate, onCreated, saved])

  function change(changes: Partial<BasicsDraft>) {
    if (!examId && !pinnedOrganization && currentOrganization) setPinnedOrganization(currentOrganization)
    setValidationFeedback(null)
    setEditor((current) => ({ ...current, draft: { ...current.draft, ...changes } }))
  }

  async function save(intent: 'draft' | 'next', retryUncertain = false) {
    if (acceptedLeave.current || pending.current || creationConfirmed.current || saveBlocked || (examId && !dirty && intent === 'draft')) return
    if (!examId && !pinnedOrganization) setPinnedOrganization(creationOrganization)
    setAttemptedSubmit(true)
    if (validateBasics(draft).title) {
      setValidationFeedback('client')
      return
    }
    if (examId && !dirty) {
      navigation.requestAdvance('clean')
      return
    }
    if (uncertain && !retryUncertain) {
      setConfirmRetry(true)
      return
    }

    const submitted = draft
    pending.current = true
    setSaving(true)
    setValidationFeedback(null)
    try {
      const response = saved && hydration
        ? await hydration.write(() => updateDraftBasics(saved, patch))
        : await createDraftExam(creationOrganization!.id, createExamRequest(submitted))
      if (!mounted.current || acceptedLeave.current) return
      if (!saved) creationConfirmed.current = true
      setUncertainCreate(false)
      setEditor((current) => ({
        ...current,
        saved: response,
        draft: rebaseBasics(examBasics(response), submitted, current.draft),
        failure: null,
      }))
      const title = !saved ? 'Draft created' : response.updatedAt === saved.updatedAt ? 'Draft is up to date' : 'Changes saved'
      toast.show({ tone: 'success', title })
      if (examId && intent === 'next') navigation.requestAdvance('saved')
    } catch (error) {
      if (!mounted.current || acceptedLeave.current || (error instanceof ApiError && error.status === 401)) return
      const nextFailure = classifyDraftSaveFailure(error, submitted)
      if (!saved && nextFailure.kind === 'uncertain') setUncertainCreate(true)
      if (error instanceof ApiError && error.status === 422) setValidationFeedback('server')
      setEditor((current) => ({ ...current, failure: nextFailure }))
    } finally {
      pending.current = false
      if (mounted.current) setSaving(false)
      navigation.finishWrite()
    }
  }

  const showForm = !examId || Boolean(saved)
  const pageTitle = draft.title.trim() || saved?.title || (examId ? 'Exam basics' : 'New exam')

  return (
    <ExamBuilderLayout examId={examId} saved={saved} newExamType={examId ? undefined : draft.type} title={pageTitle} dirty={dirty}>
      <div className="space-y-4">
        {!examId && !creationOrganization && (
          <Notice tone="info" title="Choose an organization to create an exam" action={<LinkButton to="/teacher/onboarding?new=1">Create organization</LinkButton>}>
            Your draft will belong to the organization you work in.
          </Notice>
        )}
        {hydration && <ExamHydrationFeedback state={hydration.state} retry={hydration.retry} hasSaved={Boolean(saved)} />}
        {uncertain && (
          <Notice tone="warning" title={examId ? 'Save outcome unknown' : 'Creation outcome unknown'}
            action={examId && !loading && !loadFailure && <Button onClick={hydration?.retry}>Check saved draft</Button>}>
            {examId ? 'Your changes may already be saved. Check the saved draft before trying again.' : 'The exam may already exist. Creating it again could make a duplicate.'}
          </Notice>
        )}
        {genericFailure && (
          <Notice tone="error" title={readOnly ? 'Draft is read-only' : examId ? 'Could not save changes' : 'Could not create the draft'}
            action={needsRefresh && !loading && !loadFailure && <Button onClick={hydration?.retry}>Reload saved draft</Button>}>
            {failure.message}
          </Notice>
        )}
        {showValidationSummary && <Notice tone="error" title="Check the highlighted fields before saving." />}

        {showForm && (
          <ExamBasicsForm draft={draft} organizationName={organizationName} errors={errors} readOnly={readOnly || navigation.waiting}
            footer={<ExamBuilderFooter examId={examId} step="basics" saving={saving}
              saveDisabled={saveBlocked || navigation.waiting || Boolean(examId && !dirty)}
              nextDisabled={saveBlocked || navigation.waiting} createLabel={uncertain ? 'Retry creation' : 'Create draft'} />}
            onChange={change} onSubmit={(event) => {
              event.preventDefault()
              void save(examSaveIntent(event))
            }} />
        )}
      </div>

      <ExamEditorLeaveDialog step="basics" navigation={navigation} uncertain={saving || uncertain} />
      <ConfirmDialog open={confirmRetry && !navigation.blocked} title="Try creating another draft?"
        body="The previous request may already have created this exam. Continuing could create a duplicate."
        confirmLabel="Create anyway" onConfirm={() => { void save('draft', true) }} onClose={() => setConfirmRetry(false)} />
    </ExamBuilderLayout>
  )
}
