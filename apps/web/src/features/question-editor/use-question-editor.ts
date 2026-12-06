import { useEffect, useRef, useState } from 'react'
import type { FileInfo, QuestionResponse } from '@evalune/contracts'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { createQuestion, getQuestion, updateQuestion } from './api'
import { useQuestionImages, useQuestionImageUpload, type QuestionImageCache, type UploadAttempt } from './QuestionImageField'
import {
  draftFromQuestion, hasDraftChanges, newQuestionDraft, questionPatch, rebaseQuestionDraft, sameDraft, validateDraft,
  retainQuestionErrors, toQuestionPreview, type QuestionDraft, type QuestionErrors, type QuestionPreview,
} from './question-draft'

export type QuestionEditorSeed = {
  question: QuestionResponse
  draft: QuestionDraft
  images: QuestionImageCache
  uploadFailure: UploadAttempt | null
}

type PreviewSnapshot = { question: QuestionPreview; image: FileInfo | null }

/** The host keys the editing session by its active target. Creating a Question updates that session in place. */
export function useQuestionEditor({ questionId, creationOrganizationId, initial = null, validateResponse, writeLocked = false,
  onOrganizationSuspended }: {
  questionId?: string
  creationOrganizationId?: string
  initial?: QuestionEditorSeed | null
  validateResponse?: (response: QuestionResponse, expectedId?: string) => boolean
  writeLocked?: boolean
  onOrganizationSuspended?: (message: string) => void
}) {
  const toast = useToast()
  const [question, setQuestion] = useState(() => initial?.question ?? null)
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
  const pendingSave = useRef(false)
  const mounted = useRef(false)
  const [rejectedDraft, setRejectedDraft] = useState<QuestionDraft | null>(null)
  const [saveError, setSaveError] = useState<ApiError | null>(null)
  const [suspensionMessage, setSuspensionMessage] = useState<string | null>(null)
  const [loadedFromCreate] = useState(Boolean(initial))

  const dirty = Boolean(draft && baseline && hasDraftChanges(draft, baseline, question))
  const saving = submittedDraft !== null
  const hasNewerEdits = Boolean(draft && submittedDraft && !sameDraft(draft, submittedDraft))
  const archived = Boolean(question?.archivedAt)
  const suspended = suspensionMessage !== null
  const conflict = saveError?.status === 409
  const accessLost = saveError?.status === 404 || saveError?.code === 'FORBIDDEN'
  const readOnly = archived || suspended || accessLost || writeLocked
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
  const saveDisabled = (question !== null && !dirty) || conflict || upload.uploading
  const fieldErrors = saveError?.status === 422 && rejectedDraft && draft
    ? retainQuestionErrors(saveError.fieldErrors, rejectedDraft, draft)
    : {}
  const errors = draft ? inlineErrors(fieldErrors, draft.type) : {}
  const saveOutcomeUnknown = Boolean(saveError && (saveError.status === 0 || saveError.status >= 500))
  const showSaveError = saveError && saveError.status !== 401 && (
    saveError.status !== 422 || !Object.keys(saveError.fieldErrors).length || Object.keys(fieldErrors).length > 0
  )

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    if (!questionId || (loadedFromCreate && loadAttempt === 0)) return
    // A discarded load may finish, but its result cannot update this editor.
    let active = true
    const controller = validateResponse ? new AbortController() : undefined

    async function load(id: string) {
      try {
        const loaded = await getQuestion(id, controller?.signal)
        if (!active) return
        if (validateResponse && !validateResponse(loaded, id)) {
          throw new ApiError(404, 'NOT_FOUND', 'This question is unavailable.')
        }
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

    if (controller) queueMicrotask(() => { if (active) void load(questionId) })
    else void load(questionId)
    return () => {
      active = false
      controller?.abort()
    }
  }, [questionId, loadAttempt, loadedFromCreate, validateResponse])

  function openPreview() {
    if (!draft) return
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
    setLoadError(null)
    setLoading(true)
    setLoadAttempt((attempt) => attempt + 1)
  }

  function changeDraft(next: QuestionDraft) {
    latestDraft.current = next
    setDraft(next)
  }

  function changeImage(id: string | null) {
    if (latestDraft.current) changeDraft({ ...latestDraft.current, imageFileId: id })
  }

  async function save({ notify = true } = {}) {
    const submitted = latestDraft.current
    if (!submitted || pendingSave.current || upload.isPending() || loading || readOnly || saveDisabled) return
    if (!question && (questionId || !creationOrganizationId)) return

    const validation = validateDraft(submitted)
    if (!validation.ok) return

    const request = validation.request
    const expectedId = question?.id
    const patch = question ? questionPatch(request, question) : null
    if (patch && Object.keys(patch).length === 0 && baseline) {
      changeDraft(baseline)
      setSaveError(null)
      return
    }

    pendingSave.current = true
    setSubmittedDraft(submitted)
    setRejectedDraft(null)
    setSaveError(null)
    try {
      const saved = question && patch
        ? await updateQuestion(question.id, patch)
        : await createQuestion(creationOrganizationId!, request)
      if (!mounted.current) return
      if ((expectedId !== undefined && saved?.id !== expectedId)
        || (validateResponse && (!validateResponse(saved, expectedId) || saved.archivedAt !== null))) {
        throw new ApiError(500, 'INTERNAL_ERROR', 'The server returned an invalid question acknowledgment.')
      }

      const clean = draftFromQuestion(saved)
      const current = latestDraft.current
      const next = current ? rebaseQuestionDraft(submitted, current, clean) : clean
      setQuestion(saved)
      setBaseline(clean)
      latestDraft.current = next
      setDraft(next)
      if (notify) toast.show({ tone: 'success', title: 'Question saved' })
      return saved
    } catch (error) {
      if (!mounted.current) return
      const failure = asApiError(error)
      if (failure.code === 'ORGANIZATION_SUSPENDED') {
        setSuspensionMessage(failure.message)
        onOrganizationSuspended?.(failure.message)
      } else {
        setSaveError(failure)
      }
      if (failure.status === 422) setRejectedDraft(submitted)
    } finally {
      pendingSave.current = false
      if (mounted.current) setSubmittedDraft(null)
    }
  }

  return {
    question, draft, dirty, saving, pendingSave, hasNewerEdits,
    loading, loadError, saveError, saveOutcomeUnknown, showSaveError, saveDisabled,
    errors, fieldErrors, readOnly, archived, suspended, suspensionMessage, conflict, accessLost,
    reload, changeDraft, save,
    images: {
      savedId: savedImageId,
      draftId: draftImageId,
      saved: display(savedImageId),
      staged: display(stagedImageId),
      upload,
      snapshot: imageSnapshot,
      onChange: changeImage,
    },
    preview: preview?.question ?? null,
    openPreview,
    closePreview,
    onPreviewImageError: (url: string) => { if (preview) reportPreviewImageError(preview, url) },
  }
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
