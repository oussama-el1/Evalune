import { useEffect, useRef, useState } from 'react'
import { Link, useBlocker, useNavigate, useParams } from 'react-router'
import type { FileInfo, QuestionResponse } from '@evalune/contracts'
import { Button, ConfirmDialog, Dialog, IconButton, Notice, PageHeader, Panel, Spinner } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { useFollowOrganization } from '@/features/organizations/follow-organization'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { createQuestion, getQuestion, updateQuestion } from './api'
import { QuestionForm } from './QuestionForm'
import {
  QuestionImageField, useQuestionImages, useQuestionImageUpload, type QuestionImageCache, type UploadAttempt,
} from './QuestionImageField'
import { QuestionPreviewDialog } from './QuestionPreviewDialog'
import {
  draftFromQuestion, hasDraftChanges, newQuestionDraft, questionPatch, rebaseQuestionDraft, sameDraft, validateDraft,
  retainQuestionErrors, toQuestionPreview, type QuestionDraft, type QuestionErrors, type QuestionPreview,
} from './question-draft'

type CreatedQuestion = {
  question: QuestionResponse
  draft: QuestionDraft
  images: QuestionImageCache
  uploadFailure: UploadAttempt | null
}

type PreviewSnapshot = { question: QuestionPreview; image: FileInfo | null }

export function QuestionEditorPage() {
  const { questionId } = useParams<'questionId'>()
  const [created, setCreated] = useState<CreatedQuestion | null>(null)
  const initial = created && questionId === created.question.id ? created : null

  // The parent route carries the draft and any failed File attempt in memory once.
  useEffect(() => {
    if (created && questionId) setCreated(null)
  }, [created, questionId])

  return (
    <QuestionEditor
      key={questionId ? `edit:${questionId}` : 'new'}
      questionId={questionId}
      initial={initial}
      onCreated={setCreated}
    />
  )
}

function QuestionEditor({ questionId, initial, onCreated }: {
  questionId?: string
  initial: CreatedQuestion | null
  onCreated: (created: CreatedQuestion) => void
}) {
  const navigate = useNavigate()
  const toast = useToast()
  const organization = useCurrentOrganization()
  const { state: session } = useSession()
  const [creationOrganization] = useState(() => organization)
  const [question, setQuestion] = useState(() => initial?.question ?? null)
  useFollowOrganization(question?.organizationId, 'question')
  const [baseline, setBaseline] = useState(() => {
    if (initial) return draftFromQuestion(initial.question)
    return questionId ? null : newQuestionDraft()
  })
  const [draft, setDraft] = useState(() => initial?.draft ?? baseline)
  const [preview, setPreview] = useState<PreviewSnapshot | null>(null)
  const activePreview = useRef<PreviewSnapshot | null>(null)
  const latestDraft = useRef(draft)
  const [loading, setLoading] = useState(Boolean(questionId && !initial))
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [submittedDraft, setSubmittedDraft] = useState<QuestionDraft | null>(null)
  const pendingSave = useRef<QuestionDraft | null>(null)
  const mounted = useRef(false)
  const [rejectedDraft, setRejectedDraft] = useState<QuestionDraft | null>(null)
  const [saveError, setSaveError] = useState<ApiError | null>(null)
  const [suspensionMessage, setSuspensionMessage] = useState<string | null>(null)
  const [confirmReload, setConfirmReload] = useState(false)
  const canonicalPath = useRef<string | null>(null)
  const [loadedFromCreate] = useState(Boolean(initial))

  const dirty = Boolean(draft && baseline && hasDraftChanges(draft, baseline, question))
  const saving = submittedDraft !== null
  const hasNewerEdits = Boolean(draft && submittedDraft && !sameDraft(draft, submittedDraft))
  const archived = Boolean(question?.archivedAt)
  const suspended = suspensionMessage !== null
  const conflict = saveError?.status === 409
  const accessLost = saveError?.status === 404 || saveError?.code === 'FORBIDDEN'
  const readOnly = archived || suspended || accessLost
  const savedImageId = question?.imageFileId ?? null
  const draftImageId = draft?.imageFileId ?? null
  const stagedImageId = draftImageId === savedImageId ? null : draftImageId
  const { display, remember, reportError, snapshot: imageSnapshot } = useQuestionImages(
    savedImageId, stagedImageId, initial?.images,
  )
  const upload = useQuestionImageUpload((file) => {
    remember(file)
    changeImage(file.id)
  }, readOnly, initial?.uploadFailure ?? null)
  const shouldProtectDraft = dirty || hasNewerEdits || upload.uploading
  const saveDisabled = (question !== null && !dirty) || conflict || upload.uploading
  const fieldErrors = saveError?.status === 422 && rejectedDraft && draft
    ? retainQuestionErrors(saveError.fieldErrors, rejectedDraft, draft)
    : {}
  const errors = draft ? inlineErrors(fieldErrors, draft.type) : {}
  const showSaveError = saveError && saveError.status !== 401 && (
    saveError.status !== 422 || !Object.keys(saveError.fieldErrors).length || Object.keys(fieldErrors).length > 0
  )
  const owningOrganization = question && session.status === 'signed-in'
    ? session.session.organizations.find(({ id }) => id === question.organizationId)
    : null
  const organizationName = questionId ? owningOrganization?.name : creationOrganization?.name

  const blocker = useBlocker(({ nextLocation, historyAction }) =>
    shouldProtectDraft && !(historyAction === 'REPLACE' && nextLocation.pathname === canonicalPath.current),
  )

  useEffect(() => {
    if (!shouldProtectDraft && blocker.state === 'blocked') blocker.reset()
  }, [blocker, shouldProtectDraft])

  useEffect(() => {
    if (!shouldProtectDraft) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [shouldProtectDraft])

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    if (!questionId || (loadedFromCreate && loadAttempt === 0)) return
    let active = true

    async function load(id: string) {
      try {
        const loaded = await getQuestion(id)
        if (!active) return
        const clean = draftFromQuestion(loaded)
        setQuestion(loaded)
        setBaseline(clean)
        latestDraft.current = clean
        setDraft(clean)
        setRejectedDraft(null)
        setSaveError(null)
      } catch (error) {
        if (active) setLoadError(asApiError(error))
      } finally {
        if (active) setLoading(false)
      }
    }

    void load(questionId)
    return () => { active = false }
  }, [questionId, loadAttempt, loadedFromCreate])

  useEffect(() => {
    // Let a newer upload settle before handing the draft to the canonical edit route.
    if (questionId || !question || !draft || upload.uploading || canonicalPath.current) return
    const path = `/teacher/questions/${encodeURIComponent(question.id)}/edit`
    canonicalPath.current = path
    onCreated({ question, draft, images: imageSnapshot(), uploadFailure: upload.failure })
    void navigate(path, { replace: true })
  }, [questionId, question, draft, upload.uploading, upload.failure, imageSnapshot, onCreated, navigate])

  function openPreview(draft: QuestionDraft) {
    const image = display(draft.imageFileId).file
    const snapshot = { question: toQuestionPreview(draft, image?.url), image }
    activePreview.current = snapshot
    setPreview(snapshot)
  }

  function closePreview() {
    activePreview.current = null
    setPreview(null)
  }

  function reportPreviewImageError(snapshot: PreviewSnapshot, url: string) {
    const { image } = snapshot
    if (!mounted.current || activePreview.current !== snapshot || !image || image.url !== url) return
    if (latestDraft.current?.imageFileId === image.id) reportError(image)
  }

  function reload() {
    upload.cancel()
    setConfirmReload(false)
    setLoadError(null)
    setLoading(true)
    setLoadAttempt((attempt) => attempt + 1)
  }

  function requestReload() {
    if (shouldProtectDraft) setConfirmReload(true)
    else reload()
  }

  function changeDraft(next: QuestionDraft) {
    latestDraft.current = next
    setDraft(next)
  }

  function changeImage(id: string | null) {
    if (latestDraft.current) changeDraft({ ...latestDraft.current, imageFileId: id })
  }

  async function save() {
    const submitted = latestDraft.current
    if (!submitted || pendingSave.current || upload.isPending() || loading || readOnly || saveDisabled) return
    if (!question && (questionId || !creationOrganization)) return

    const validation = validateDraft(submitted)
    if (!validation.ok) return

    const request = validation.request
    const patch = question ? questionPatch(request, question) : null
    if (patch && Object.keys(patch).length === 0 && baseline) {
      changeDraft(baseline)
      setSaveError(null)
      return
    }

    pendingSave.current = submitted
    setSubmittedDraft(submitted)
    setRejectedDraft(null)
    setSaveError(null)
    try {
      const saved = question && patch
        ? await updateQuestion(question.id, patch)
        : await createQuestion(creationOrganization!.id, request)
      if (!mounted.current) return

      const clean = draftFromQuestion(saved)
      const current = latestDraft.current
      const next = current ? rebaseQuestionDraft(submitted, current, clean) : clean
      setQuestion(saved)
      setBaseline(clean)
      latestDraft.current = next
      setDraft(next)
      toast.show({ tone: 'success', title: 'Question saved' })
    } catch (error) {
      if (!mounted.current) return
      const failure = asApiError(error)
      if (failure.code === 'ORGANIZATION_SUSPENDED') {
        setSuspensionMessage(failure.message)
      } else {
        setSaveError(failure)
      }
      if (failure.status === 422) setRejectedDraft(submitted)
    } finally {
      pendingSave.current = null
      if (mounted.current) setSubmittedDraft(null)
    }
  }

  return (
    <div className="mx-auto max-w-[680px]">
      <PageHeader
        title={questionId ? 'Edit question' : 'New question'}
        description={organizationName ?? (question ? 'Question bank' : undefined)}
      />

      {!questionId && !creationOrganization ? (
        <Notice title="Set up an organization to add questions">
          <Link className="font-medium text-ever underline" to="/teacher/onboarding">Set up organization</Link>
        </Notice>
      ) : loading ? (
        <Panel>
          <p role="status" className="flex items-center gap-2 text-body text-muted"><Spinner /> Loading question…</p>
        </Panel>
      ) : (
        <div className="space-y-4">
          {loadError && loadError.status !== 401 && (
            <Notice tone="error" title={loadError.status === 404 ? 'Question unavailable' : "Couldn't load the question"}>
              <p>{loadError.status === 404 ? 'This question is missing or you no longer have access.' : loadError.message}</p>
              <Button className="mt-2" size="sm" onClick={requestReload}>
                Retry loading
              </Button>
            </Notice>
          )}
          {archived && <Notice title="Archived question">You can view this question here.</Notice>}
          {suspended && (
            <Notice tone="error" title="Organization suspended">
              <p>{suspensionMessage}</p>
              {questionId && <Button className="mt-2" size="sm" onClick={requestReload}>Reload question</Button>}
            </Notice>
          )}
          {showSaveError && (
            <Notice tone="error" title={conflict ? 'Save conflict' : "Couldn't save the question"}>
              <p>{saveError.message}</p>
              {!questionId && (saveError.status === 0 || saveError.status >= 500) && (
                <p className="mt-1">The question may already have been created. Saving again could create a duplicate.</p>
              )}
              {saveError.status === 422 && Object.entries(fieldErrors).filter(([key]) => !(key in errors)).map(([key, messages]) => (
                <p key={key}>{messages.join(' ')}</p>
              ))}
              {questionId && (conflict || accessLost) && (
                <Button className="mt-2" size="sm" onClick={requestReload}>
                  Reload question
                </Button>
              )}
            </Notice>
          )}
          {draft && (
            <Panel
              title="Question"
              actions={<IconButton icon="eye" label="Preview as student" onClick={() => openPreview(draft)} />}
            >
              <QuestionForm
                draft={draft}
                errors={errors}
                readOnly={readOnly}
                saving={saving}
                saveDisabled={saveDisabled}
                imageField={(
                  <QuestionImageField
                    savedId={savedImageId}
                    draftId={draftImageId}
                    saved={display(savedImageId)}
                    staged={display(stagedImageId)}
                    upload={upload}
                    readOnly={readOnly}
                    errors={[...new Set([...(errors.imageFileId ?? []), ...(errors.fileId ?? [])])]}
                    onChange={changeImage}
                  />
                )}
                onChange={changeDraft}
                onSave={() => void save()}
              />
            </Panel>
          )}
        </div>
      )}

      <QuestionPreviewDialog
        question={preview?.question ?? null}
        onClose={closePreview}
        onImageError={(url) => { if (preview) reportPreviewImageError(preview, url) }}
      />

      <Dialog
        open={shouldProtectDraft && blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Discard unsaved changes?"
        description={saving
          ? 'The submitted save may still finish. Any edits made after you submitted it will be lost if you leave.'
          : upload.uploading ? 'The image upload is still in progress. Leave to discard this draft.'
            : 'Changes made since your last save will be lost if you leave.'}
        footer={(
          <>
            <Button onClick={() => blocker.reset?.()}>Stay</Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>Discard and leave</Button>
          </>
        )}
      />
      <ConfirmDialog
        open={confirmReload}
        onClose={() => setConfirmReload(false)}
        onConfirm={reload}
        title="Reload the saved question?"
        body="Your unsaved changes will be discarded once the saved question loads."
        confirmLabel="Discard and reload"
        cancelLabel="Keep editing"
        danger
      />
    </div>
  )
}

function asApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong. Try again in a moment.')
}

const commonFields = ['type', 'text', 'points', 'tags', 'difficulty', 'imageFileId', 'fileId']

function inlineErrors(errors: QuestionErrors, type: QuestionDraft['type']): QuestionErrors {
  return Object.fromEntries(Object.entries(errors).filter(([key]) => {
    if (commonFields.includes(key)) return true
    if (type === 'short') return key === 'referenceAnswer' || key === 'gradingNotes'
    if (key === 'partialCredit') return type === 'qcm_multiple'
    return key === 'options' || key === 'correctOptionIds' || /^options\.\d+(?:\.(?:id|text))?$/.test(key)
  }))
}
