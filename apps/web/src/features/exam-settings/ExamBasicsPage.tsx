import { useEffect, useRef, useState } from 'react'
import { matchRoutes, useBlocker, useNavigate, useParams } from 'react-router'
import type { CreateDraftExamResponse, UserOrganization } from '@evalune/contracts'
import { Button, ConfirmDialog, Notice, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { useToast } from '@/components/toast/ToastProvider'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { ExamBasicsForm } from './ExamBasicsForm'
import { ExamBuilderLayout, examBasicsPath } from './ExamBuilderLayout'
import { createDraftExam, updateDraftBasics } from './draft-exam-api'
import {
  createExamRequest, currentBasicsErrors, emptyBasics, examBasics, patchExamRequest, rebaseBasics, validateBasics,
  type BasicsDraft,
} from './exam-draft'
import { useExamHydration, type ExamHydrationFailure } from './exam-hydration'

type SavedBasics = { saved: CreateDraftExamResponse; draft: BasicsDraft }
type SaveFailure = {
  kind: 'rejected' | 'uncertain' | 'conflict' | 'locked'
  message: string
  fieldErrors: Record<string, string[]>
  submitted: BasicsDraft
}

export const examBasicsRoutes = [
  { path: 'teacher/exams/new', element: null },
  { path: 'teacher/exams/:examId/edit/basics', element: null },
]

function classifyFailure(error: unknown, submitted: BasicsDraft): SaveFailure {
  if (!(error instanceof ApiError) || error.status === 0 || error.status >= 500 || error.status === 408) {
    return { kind: 'uncertain', message: '', fieldErrors: {}, submitted }
  }
  if (error.code === 'ORGANIZATION_SUSPENDED' || error.status === 403 || error.status === 404) {
    return { kind: 'locked', message: error.message, fieldErrors: {}, submitted }
  }
  return {
    kind: error.status === 409 ? 'conflict' : 'rejected',
    message: error.message,
    fieldErrors: error.status === 422 ? error.fieldErrors : {},
    submitted,
  }
}

export function ExamBuilderPage() {
  const { examId } = useParams<'examId'>()
  const [created, setCreated] = useState<SavedBasics | null>(null)
  const initial = examId && created?.saved.id === examId ? created : null

  useEffect(() => {
    if (examId && created) setCreated(null)
  }, [examId, created])

  return examId
    ? <PersistedExamBasics key={examId} examId={examId} initial={initial} />
    : <ExamBasicsEditor onCreated={setCreated} />
}

function PersistedExamBasics({ examId, initial }: { examId: string; initial: SavedBasics | null }) {
  const hydration = useExamHydration(examId)
  return <ExamBasicsEditor examId={examId} initial={initial} hydration={hydration} />
}

type ExamBasicsEditorProps =
  | { examId?: undefined; initial?: undefined; onCreated: (result: SavedBasics) => void; hydration?: undefined }
  | { examId: string; initial: SavedBasics | null; onCreated?: undefined; hydration: ReturnType<typeof useExamHydration> }

function ExamBasicsEditor({ examId, initial, onCreated, hydration }: ExamBasicsEditorProps) {
  const navigate = useNavigate()
  const toast = useToast()
  const currentOrganization = useCurrentOrganization()
  const { state: session } = useSession()
  const [pinnedOrganization, setPinnedOrganization] = useState<UserOrganization | null>(null)
  const creationOrganization = pinnedOrganization ?? currentOrganization
  const [editor, setEditor] = useState(() => ({
    saved: initial?.saved ?? null,
    draft: initial?.draft ?? emptyBasics,
    failure: null as SaveFailure | null,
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
  const mounted = useRef(false)
  const canonical = useRef<string | null>(null)
  const acceptedLeave = useRef(false)

  const patch = patchExamRequest(draft, saved ?? emptyBasics)
  const dirty = Object.keys(patch).length > 0
  const uncertain = uncertainCreate || failure?.kind === 'uncertain'
  const protect = dirty || saving || uncertain
  const needsRefresh = Boolean(examId && (uncertain || failure?.kind === 'conflict'))
  const accessLost = loadFailure?.kind === 'access' || loadFailure?.kind === 'unavailable' ||
    (loadFailure?.kind === 'api' && loadFailure.error instanceof ApiError && loadFailure.error.status === 422)
  const readOnly = failure?.kind === 'locked' || accessLost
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

  const blocker = useBlocker(({ historyAction, nextLocation }) => {
    if (!mounted.current || (!protect && !pending.current)) return false
    if (historyAction === 'REPLACE' && nextLocation.pathname === canonical.current) return false
    const nextEditor = matchRoutes(examBasicsRoutes, nextLocation)?.[0]
    return !nextEditor || nextEditor.params.examId !== examId
  })

  useEffect(() => {
    if (!protect && !acceptedLeave.current && blocker.state === 'blocked') blocker.reset()
  }, [blocker, protect])

  useEffect(() => {
    if (!protect) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [protect])

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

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
    const path = examBasicsPath(saved.id)
    canonical.current = path
    onCreated({ saved, draft })
    void navigate(path, { replace: true })
  }, [draft, navigate, onCreated, saved])

  function change(changes: Partial<BasicsDraft>) {
    if (!examId && !pinnedOrganization && currentOrganization) setPinnedOrganization(currentOrganization)
    setValidationFeedback(null)
    setEditor((current) => ({ ...current, draft: { ...current.draft, ...changes } }))
  }

  function confirmLeave() {
    if (blocker.state !== 'blocked' || acceptedLeave.current) return
    // ConfirmDialog also calls onClose after confirming. A browser POP may still be in flight.
    acceptedLeave.current = true
    blocker.proceed()
  }

  function cancelLeave() {
    if (blocker.state === 'blocked' && !acceptedLeave.current) blocker.reset()
  }

  async function save(retryUncertain = false) {
    if (acceptedLeave.current || pending.current || creationConfirmed.current || loading || loadFailure || readOnly || needsRefresh || (examId ? !saved || !dirty : !creationOrganization)) return
    if (!examId && !pinnedOrganization) setPinnedOrganization(creationOrganization)
    setAttemptedSubmit(true)
    if (validateBasics(draft).title) {
      setValidationFeedback('client')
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
      const response = saved
        ? await updateDraftBasics(saved, patch)
        : await createDraftExam(creationOrganization!.id, createExamRequest(submitted))
      if (!mounted.current || acceptedLeave.current) return
      // Basics can use the PATCH acknowledgment immediately. A later step must read a fresh pair.
      if (saved) hydration?.invalidate()
      else creationConfirmed.current = true
      setUncertainCreate(false)
      setEditor((current) => ({
        ...current,
        saved: response,
        draft: rebaseBasics(examBasics(response), submitted, current.draft),
        failure: null,
      }))
      const title = !saved ? 'Draft created' : response.updatedAt === saved.updatedAt ? 'Draft is up to date' : 'Changes saved'
      toast.show({ tone: 'success', title })
    } catch (error) {
      if (!mounted.current || acceptedLeave.current || (error instanceof ApiError && error.status === 401)) return
      const nextFailure = classifyFailure(error, submitted)
      if (!saved && nextFailure.kind === 'uncertain') setUncertainCreate(true)
      if (error instanceof ApiError && error.status === 422) setValidationFeedback('server')
      setEditor((current) => ({ ...current, failure: nextFailure }))
    } finally {
      pending.current = false
      if (mounted.current) setSaving(false)
    }
  }

  const submitLabel = examId ? 'Save changes' : uncertain ? 'Retry creation' : 'Create draft'
  const showForm = !examId || Boolean(saved)
  const pageTitle = draft.title.trim() || saved?.title || (examId ? 'Exam basics' : 'New exam')

  return (
    <ExamBuilderLayout examId={examId} saved={saved} title={pageTitle} dirty={dirty}>
      <div className="space-y-4">
        {!examId && !creationOrganization && (
          <Notice tone="info" title="Choose an organization to create an exam" action={<LinkButton to="/teacher/onboarding?new=1">Create organization</LinkButton>}>
            Your draft will belong to the organization you work in.
          </Notice>
        )}
        {loadFailure && (
          <Notice tone="error" title={accessLost ? 'Draft unavailable' : 'Could not load the draft'}
            action={<Button onClick={hydration?.retry}>Retry loading</Button>}>
            {hydrationMessage(loadFailure)}
            {saved && <p className="mt-1">The editor is showing its last known values and any local edits. Retry to check the saved draft.</p>}
          </Notice>
        )}
        {loading && (
          <div role="status" className="flex items-center gap-2 text-body text-muted"><Spinner /> Loading draft</div>
        )}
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
          <ExamBasicsForm draft={draft} organizationName={organizationName} errors={errors} readOnly={readOnly}
            saving={saving} saveDisabled={loading || Boolean(loadFailure) || needsRefresh || (examId ? !dirty : !creationOrganization || Boolean(saved))}
            submitLabel={submitLabel} onChange={change} onSubmit={() => void save()} />
        )}
      </div>

      <ConfirmDialog open={blocker.state === 'blocked'} title="Leave exam basics?"
        body={saving || uncertain ? 'The last request may already have reached the server. Changes in this editor will be lost when you leave.' : 'Your unsaved changes will be lost.'}
        confirmLabel="Leave" cancelLabel="Keep editing" onConfirm={confirmLeave} onClose={cancelLeave} danger />
      <ConfirmDialog open={confirmRetry && blocker.state !== 'blocked'} title="Try creating another draft?"
        body="The previous request may already have created this exam. Continuing could create a duplicate."
        confirmLabel="Create anyway" onConfirm={() => { void save(true) }} onClose={() => setConfirmRetry(false)} />
    </ExamBuilderLayout>
  )
}

function hydrationMessage(failure: ExamHydrationFailure): string {
  switch (failure.kind) {
    case 'unavailable':
      return 'This exam is missing or is no longer an accessible draft.'
    case 'access':
      return 'You do not have access to this draft.'
    case 'identity':
    case 'malformed':
      return 'The server returned invalid draft data.'
    case 'mismatch':
      return 'The saved settings and question selection have different versions. Retry to load them together.'
    case 'api':
      return failure.error instanceof ApiError
        ? failure.error.message
        : 'The settings and question selection could not be loaded.'
  }
}
