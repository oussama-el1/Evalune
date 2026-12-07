import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import type { CreateDraftExamResponse, UserOrganization } from '@evalune/contracts'
import { Button, Notice } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { useToast } from '@/components/toast/ToastProvider'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { useSession, type SessionState } from '@/lib/session'
import { ExamBasicsForm } from './ExamBasicsForm'
import { ExamBuilderFooter } from './ExamBuilderFooter'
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

type SaveIntent = 'draft' | 'next'

export function ExamBasicsEditor(props: ExamBasicsEditorProps) {
  const { state: session } = useSession()
  const authentication = getAuthenticationGeneration()
  const userId = session.status === 'signed-in' ? session.session.user.id : ''
  return <ScopedExamBasicsEditor key={`${authentication.id}:${userId}:${props.examId ?? 'new'}`}
    {...props} session={session} authentication={authentication} />
}

function ScopedExamBasicsEditor({ examId, initial, onCreated, hydration, session, authentication }: ExamBasicsEditorProps & {
  session: SessionState
  authentication: ReturnType<typeof getAuthenticationGeneration>
}) {
  const navigate = useNavigate()
  const toast = useToast()
  const currentOrganization = useCurrentOrganization()
  const [pinnedOrganization, setPinnedOrganization] = useState<UserOrganization | null>(null)
  const creationOrganization = pinnedOrganization ?? currentOrganization
  const [editor, setEditor] = useState(() => ({
    saved: initial?.saved ?? null,
    draft: initial?.draft ?? emptyBasics,
    failure: null as DraftSaveFailure<BasicsDraft> | null,
    lastHydratedExam: null as Readonly<CreateDraftExamResponse> | null,
    creationIntent: null as SaveIntent | null,
  }))
  const { draft, saved, failure, creationIntent } = editor
  const loading = hydration?.state.status === 'loading'
  const loadFailure = hydration?.state.status === 'error' ? hydration.state.failure : null
  const [saving, setSaving] = useState(false)
  const [attemptedSubmit, setAttemptedSubmit] = useState(false)
  const [validationFeedback, setValidationFeedback] = useState<'client' | 'server' | null>(null)
  const pending = useRef(false)
  const creationConfirmed = useRef(false)
  const canonical = useRef<string | null>(null)

  const patch = patchExamRequest(draft, saved ?? emptyBasics)
  const dirty = Object.keys(patch).length > 0
  const uncertain = failure?.kind === 'uncertain'
  const protect = dirty || saving || uncertain
  const needsRefresh = Boolean(examId && (uncertain || failure?.kind === 'conflict'))
  const readOnly = failure?.kind === 'locked' || hydrationAccessLost(loadFailure)
  const organizationId = examId ? saved?.organizationId : creationOrganization?.id
  const member = session.status === 'signed-in' && session.session.organizations.find(({ id }) => id === organizationId)
  const writableOrganization = member ? member.id : null
  const activeOrganization = useRef(writableOrganization)
  useLayoutEffect(() => {
    activeOrganization.current = writableOrganization
  }, [writableOrganization])
  const saveBlocked = loading || Boolean(loadFailure) || readOnly || uncertain || needsRefresh ||
    authentication.ended || !writableOrganization || (examId ? !saved : Boolean(saved))
  const clientErrors = attemptedSubmit ? validateBasics(draft) : {}
  const serverErrors = failure ? currentBasicsErrors(failure.fieldErrors, failure.submitted, draft) : {}
  const errors = { ...serverErrors, ...clientErrors }
  const genericFailure = failure && failure.kind !== 'uncertain' && (Object.keys(failure.fieldErrors).length === 0 ||
    Object.keys(failure.fieldErrors).some((field) => !Object.hasOwn(draft, field)))
  const showValidationSummary = validationFeedback === 'client' ? Boolean(clientErrors.title)
    : validationFeedback === 'server' && !genericFailure && Object.keys(serverErrors).length > 0
  const organizationName = (member && member.name) || (saved ? 'Exam organization' : creationOrganization?.name ?? 'No organization selected')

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
    setEditor({ saved: snapshot.exam, draft: rebased, failure: null, lastHydratedExam: snapshot.exam, creationIntent: null })
  }

  useEffect(() => {
    if (!onCreated || !saved || !creationIntent || canonical.current || acceptedLeave.current ||
      authentication !== getAuthenticationGeneration() || writableOrganization !== saved.organizationId) return
    const step = creationIntent === 'next' && !dirty ? 'source' : 'basics'
    const path = examStepPath(saved.id, step)
    canonical.current = path
    if (step === 'basics') onCreated({ saved, draft })
    void navigate(path, { replace: true })
  }, [acceptedLeave, authentication, creationIntent, dirty, draft, navigate, onCreated, saved, writableOrganization])

  function change(changes: Partial<BasicsDraft>) {
    if (!examId && !pinnedOrganization && currentOrganization) setPinnedOrganization(currentOrganization)
    setValidationFeedback(null)
    setEditor((current) => ({ ...current, draft: { ...current.draft, ...changes } }))
  }

  async function save(intent: SaveIntent) {
    const isCurrent = () => mounted.current && !acceptedLeave.current &&
      authentication === getAuthenticationGeneration() && activeOrganization.current === writableOrganization
    if (!isCurrent() || pending.current || creationConfirmed.current || saveBlocked ||
      !writableOrganization || (examId && !dirty && intent === 'draft')) return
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
    const submitted = draft
    pending.current = true
    setSaving(true)
    setValidationFeedback(null)
    try {
      const response = saved && hydration
        ? await hydration.write(() => updateDraftBasics(saved, patch))
        : await createDraftExam(writableOrganization, createExamRequest(submitted))
      if (!isCurrent()) return
      if (!examId) creationConfirmed.current = true
      setEditor((current) => ({
        ...current,
        saved: response,
        draft: rebaseBasics(examBasics(response), submitted, current.draft),
        failure: null,
        creationIntent: examId ? null : intent,
      }))
      const title = !saved ? 'Draft created' : response.updatedAt === saved.updatedAt ? 'Draft is up to date' : 'Changes saved'
      toast.show({ tone: 'success', title })
      if (examId && intent === 'next') navigation.requestAdvance('saved')
    } catch (error) {
      if (!isCurrent() || (error instanceof ApiError && error.status === 401)) return
      const nextFailure = classifyDraftSaveFailure(error, submitted)
      if (error instanceof ApiError && error.status === 422) setValidationFeedback('server')
      setEditor((current) => ({ ...current, failure: nextFailure }))
    } finally {
      pending.current = false
      if (mounted.current) setSaving(false)
      navigation.finishWrite()
    }
  }

  const showForm = !examId || Boolean(saved)
  const actionsDisabled = saveBlocked || navigation.waiting
  const pageTitle = draft.title.trim() || saved?.title || (examId ? 'Exam basics' : 'New exam')

  return (
    <ExamBuilderLayout examId={examId} saved={saved} newExamType={examId ? undefined : draft.type} title={pageTitle} dirty={dirty}
      showSavedStatus={Boolean(saved && !actionsDisabled && !saving)}
      draftAction={<Button variant="secondary" disabled={actionsDisabled || saving || Boolean(examId && !dirty)}
        onClick={() => void save('draft')}>Save as draft</Button>}>
      <div className="space-y-4">
        {!examId && !creationOrganization && (
          <Notice tone="info" title="Choose an organization to create an exam" action={<LinkButton to="/teacher/onboarding?new=1">Create organization</LinkButton>}>
            Your draft will belong to the organization you work in.
          </Notice>
        )}
        {hydration && <ExamHydrationFeedback state={hydration.state} retry={hydration.retry} hasSaved={Boolean(saved)} />}
        {uncertain && (
          <Notice tone="warning" title={examId ? 'Save outcome unknown' : 'Creation outcome unknown'}
            action={examId
              ? !loading && !loadFailure && <Button onClick={hydration?.retry}>Check saved draft</Button>
              : <LinkButton to="/teacher/exams">Check the Exams list</LinkButton>}>
            {examId ? 'Your changes may already be saved. Check the saved draft before trying again.' : 'The exam may already exist. Check the Exams list before trying to create another draft.'}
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
            footer={<ExamBuilderFooter step="basics" saving={saving} nextDisabled={actionsDisabled} />}
            onChange={change} onSubmit={(event) => {
              event.preventDefault()
              void save('next')
            }} />
        )}
      </div>

      <ExamEditorLeaveDialog step="basics" navigation={navigation} uncertain={saving || uncertain} />
    </ExamBuilderLayout>
  )
}
