import { useEffect, useRef, useState } from 'react'
import { Link, matchRoutes, useBlocker, useNavigate, useParams } from 'react-router'
import type { CreateDraftExamResponse, UserOrganization } from '@evalune/contracts'
import { Button, ConfirmDialog, Icon, Notice, PageHeader, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { useToast } from '@/components/toast/ToastProvider'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { ExamBasicsForm } from './ExamBasicsForm'
import { createDraftExam, getDraftExam, updateDraftBasics } from './draft-exam-api'
import {
  createExamRequest, currentBasicsErrors, emptyBasics, examBasics, patchExamRequest, rebaseBasics, validateBasics,
  type BasicsDraft,
} from './exam-draft'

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

export function ExamBasicsPage() {
  const { examId } = useParams<'examId'>()
  const [created, setCreated] = useState<SavedBasics | null>(null)
  const initial = examId && created?.saved.id === examId ? created : null

  // The canonical editor consumes the in-memory handoff once. Refreshes load from the API.
  useEffect(() => {
    if (examId && created) setCreated(null)
  }, [examId, created])

  return <ExamBasicsEditor key={examId ? `edit:${examId}` : 'new'} examId={examId} initial={initial} onCreated={setCreated} />
}

function ExamBasicsEditor({ examId, initial, onCreated }: {
  examId: string | undefined
  initial: SavedBasics | null
  onCreated: (result: SavedBasics) => void
}) {
  const navigate = useNavigate()
  const toast = useToast()
  const currentOrganization = useCurrentOrganization()
  const { state: session } = useSession()
  const [pinnedOrganization, setPinnedOrganization] = useState<UserOrganization | null>(null)
  const creationOrganization = pinnedOrganization ?? currentOrganization
  const [editor, setEditor] = useState(() => ({ saved: initial?.saved ?? null, draft: initial?.draft ?? emptyBasics, failure: null as SaveFailure | null }))
  const { draft, saved, failure } = editor
  const [loading, setLoading] = useState(Boolean(examId && !initial))
  const [loadError, setLoadError] = useState<{ message: string; unavailable: boolean } | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [fromCreate] = useState(Boolean(initial))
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
  const readOnly = failure?.kind === 'locked' || Boolean(loadError?.unavailable)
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

  useEffect(() => {
    if (!examId || (fromCreate && loadAttempt === 0)) return
    let active = true
    const id = examId

    async function load() {
      try {
        const response = await getDraftExam(id)
        if (!active) return
        const latest = examBasics(response)
        setEditor((current) => {
          if (!current.saved) return { saved: response, draft: latest, failure: null }
          let rebased = rebaseBasics(latest, examBasics(current.saved), current.draft)
          if (current.failure?.kind === 'uncertain') {
            // An uncertain PATCH may have saved the submitted values, including values since changed back locally.
            rebased = rebaseBasics(rebased, current.failure.submitted, current.draft)
          }
          return { saved: response, draft: rebased, failure: null }
        })
      } catch (error) {
        if (!active || (error instanceof ApiError && error.status === 401)) return
        const unavailable = error instanceof ApiError && [403, 404, 422].includes(error.status)
        setLoadError({
          unavailable,
          message: error instanceof Error ? error.message : 'The draft could not be loaded.',
        })
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => { active = false }
  }, [examId, fromCreate, loadAttempt])

  useEffect(() => {
    if (examId || !saved || canonical.current || acceptedLeave.current) return
    const path = `/teacher/exams/${encodeURIComponent(saved.id)}/edit/basics`
    canonical.current = path
    onCreated({ saved, draft })
    void navigate(path, { replace: true })
  }, [draft, examId, navigate, onCreated, saved])

  function reload() {
    setLoadError(null)
    setLoading(true)
    setLoadAttempt((attempt) => attempt + 1)
  }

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
    if (acceptedLeave.current || pending.current || creationConfirmed.current || loading || readOnly || needsRefresh || (examId ? !saved || !dirty : !creationOrganization)) return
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
      if (!saved) creationConfirmed.current = true
      setUncertainCreate(false)
      setEditor((current) => ({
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
  const pageTitle = draft.title.trim() || (examId ? 'Exam basics' : 'New exam')

  return (
    <div className="mx-auto max-w-5xl wrap-anywhere">
      <PageHeader
        title={pageTitle}
        breadcrumb={(
          <nav aria-label="Breadcrumb" className="mb-2 text-meta text-muted">
            <ol className="flex items-center gap-1.5">
              <li><Link to="/teacher/exams" className="hover:text-ink">Exams</Link></li>
              <li aria-hidden="true"><Icon name="chevronR" size={12} /></li>
              <li aria-current="page" className="text-ink-2">{examId ? 'Basics' : 'New exam'}</li>
            </ol>
          </nav>
        )}
        description={saved && (
          <span className="inline-flex flex-wrap items-center gap-2">
            <ExamStatusChip status={saved.status} />
            {dirty && <span>Unsaved changes</span>}
          </span>
        )}
        actions={<LinkButton to="/teacher/exams" variant="tertiary">Exit</LinkButton>}
      />

      <div className="space-y-4">
        {!examId && !creationOrganization && (
          <Notice tone="info" title="Choose an organization to create an exam" action={<LinkButton to="/teacher/onboarding?new=1">Create organization</LinkButton>}>
            Your draft will belong to the organization you work in.
          </Notice>
        )}
        {loadError && (
          <Notice tone="error" title={loadError.unavailable ? 'Draft unavailable' : 'Could not load the draft'}
            action={!loadError.unavailable && <Button onClick={reload}>Retry loading</Button>}>
            {loadError.message}
          </Notice>
        )}
        {loading && (
          <div role="status" className="flex items-center gap-2 text-body text-muted"><Spinner /> Loading draft</div>
        )}
        {uncertain && (
          <Notice tone="warning" title={examId ? 'Save outcome unknown' : 'Creation outcome unknown'}
            action={examId && !loading && !loadError && <Button onClick={reload}>Check saved draft</Button>}>
            {examId ? 'Your changes may already be saved. Check the saved draft before trying again.' : 'The exam may already exist. Creating it again could make a duplicate.'}
          </Notice>
        )}
        {genericFailure && (
          <Notice tone="error" title={readOnly ? 'Draft is read-only' : examId ? 'Could not save changes' : 'Could not create the draft'}
            action={needsRefresh && !loading && !loadError && <Button onClick={reload}>Reload saved draft</Button>}>
            {failure.message}
          </Notice>
        )}
        {showValidationSummary && <Notice tone="error" title="Check the highlighted fields before saving." />}

        {showForm && (
          <ExamBasicsForm draft={draft} organizationName={organizationName} errors={errors} readOnly={readOnly}
            saving={saving} saveDisabled={loading || needsRefresh || (examId ? !dirty : !creationOrganization || Boolean(saved))}
            submitLabel={submitLabel} onChange={change} onSubmit={() => void save()} />
        )}
      </div>

      <ConfirmDialog open={blocker.state === 'blocked'} title="Leave exam basics?"
        body={saving || uncertain ? 'The last request may already have reached the server. Changes in this editor will be lost when you leave.' : 'Your unsaved changes will be lost.'}
        confirmLabel="Leave" cancelLabel="Keep editing" onConfirm={confirmLeave} onClose={cancelLeave} danger />
      <ConfirmDialog open={confirmRetry && blocker.state !== 'blocked'} title="Try creating another draft?"
        body="The previous request may already have created this exam. Continuing could create a duplicate."
        confirmLabel="Create anyway" onConfirm={() => { void save(true) }} onClose={() => setConfirmRetry(false)} />
    </div>
  )
}
