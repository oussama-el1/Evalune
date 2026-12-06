import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { QuestionResponse } from '@evalune/contracts'
import { useBlocker } from 'react-router'
import { Button, ConfirmDialog, Dialog, Drawer, Notice, Spinner } from '@evalune/ui'
import { getAuthenticationGeneration } from '@/lib/api'
import { removeQuestion } from './api'
import { QuestionEditorNotices } from './QuestionEditorNotices'
import { QuestionForm } from './QuestionForm'
import { QuestionImageField } from './QuestionImageField'
import { QuestionPreviewDialog } from './QuestionPreviewDialog'
import { useQuestionEditor } from './use-question-editor'

/** Edits or creates a question while the bank behind it retains its query. */
export function QuestionEditDrawer(props: {
  questionId?: string
  organizationId: string
  ownerId: string
  onClose: () => void
  onSaved: () => void
  onRemoved: () => void
}) {
  return <QuestionEditPanel key={props.questionId ?? 'new'} {...props} />
}

function QuestionEditPanel({ questionId, organizationId, ownerId, onClose, onSaved, onRemoved }: {
  questionId?: string
  organizationId: string
  ownerId: string
  onClose: () => void
  onSaved: () => void
  onRemoved: () => void
}) {
  const authentication = getAuthenticationGeneration()
  const validateResponse = useCallback((question: QuestionResponse) =>
    authentication === getAuthenticationGeneration() &&
    (!questionId || question?.id === questionId) && question.organizationId === organizationId && question.ownerId === ownerId,
  [authentication, questionId, organizationId, ownerId])
  const editor = useQuestionEditor({ questionId, creationOrganizationId: organizationId, validateResponse })
  const { draft, images, loading, saving } = editor
  const [confirmRemove, setConfirmRemove] = useState(false)
  const canRemove = Boolean(questionId && editor.question && !editor.readOnly)
  const [confirmClose, setConfirmClose] = useState(false)
  const [confirmReload, setConfirmReload] = useState(false)
  const [savedOnce, setSavedOnce] = useState(false)
  const unsaved = editor.dirty || editor.hasNewerEdits || images.upload.uploading || saving
  const leavePage = useBlocker(({ currentLocation, nextLocation }) =>
    unsaved && currentLocation.pathname !== nextLocation.pathname)

  useWarnBeforeUnload(unsaved)

  useEffect(() => {
    if (!unsaved && leavePage.state === 'blocked') leavePage.reset()
  }, [leavePage, unsaved])

  // Close once the save has landed, unless the teacher kept typing while it ran.
  useEffect(() => {
    if (!savedOnce || saving) return
    if (unsaved) setSavedOnce(false)
    else onSaved()
  }, [savedOnce, unsaved, saving, onSaved])

  function requestClose() {
    if (unsaved) setConfirmClose(true)
    else onClose()
  }

  function requestReload() {
    if (unsaved) setConfirmReload(true)
    else editor.reload()
  }

  async function save() {
    const saved = await editor.save()
    if (saved) setSavedOnce(true)
  }

  return (
    <Drawer open onClose={requestClose} size="lg" title={questionId ? 'Edit question' : 'New question'} description="Question bank">
      <div className="space-y-4">
        {loading && (
          <p role="status" className="flex items-center gap-2 text-body text-muted"><Spinner /> Loading question…</p>
        )}
        <QuestionEditorNotices editor={editor} editing={Boolean(questionId)} onReload={requestReload} />
        {!loading && draft && (
          <>
            <div className="flex justify-end">
              <Button size="sm" variant="tertiary" icon="eye" onClick={editor.openPreview}>Preview as student</Button>
            </div>
            <QuestionForm
              startAction={canRemove && (
                <Button variant="danger" aria-haspopup="dialog" disabled={saving || images.upload.uploading}
                  onClick={() => {
                    if (!editor.pendingSave.current && !images.upload.isPending()) setConfirmRemove(true)
                  }}>Remove question</Button>
              )}
              draft={draft}
              errors={editor.errors}
              readOnly={editor.readOnly}
              saving={saving}
              saveDisabled={editor.saveDisabled}
              imageField={(
                <QuestionImageField
                  savedId={images.savedId}
                  draftId={images.draftId}
                  saved={images.saved}
                  staged={images.staged}
                  upload={images.upload}
                  readOnly={editor.readOnly}
                  errors={[...new Set([...(editor.errors.imageFileId ?? []), ...(editor.errors.fileId ?? [])])]}
                  onChange={images.onChange}
                />
              )}
              onChange={editor.changeDraft}
              onSave={() => void save()}
            />
          </>
        )}
      </div>

      {confirmRemove && canRemove && editor.question && (
        <QuestionRemoveDialog item={editor.question} authentication={authentication} dirty={unsaved}
          onClose={() => setConfirmRemove(false)} onRemoved={onRemoved} />
      )}
      <QuestionPreviewDialog question={editor.preview} onClose={editor.closePreview} onImageError={editor.onPreviewImageError} />
      <ConfirmDialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        onConfirm={onClose}
        title="Discard unsaved changes?"
        body="Changes made since your last save will be lost if you close this panel."
        confirmLabel="Discard and close"
        cancelLabel="Keep editing"
        danger
      />
      <ConfirmDialog
        open={confirmReload}
        onClose={() => setConfirmReload(false)}
        onConfirm={() => {
          setConfirmReload(false)
          editor.reload()
        }}
        title="Reload the saved question?"
        body="Your unsaved changes will be discarded once the saved question loads."
        confirmLabel="Discard and reload"
        cancelLabel="Keep editing"
        danger
      />
      <Dialog
        open={leavePage.state === 'blocked'}
        onClose={() => leavePage.reset?.()}
        title="Discard unsaved changes?"
        description="Changes made since your last save will be lost if you leave."
        footer={(
          <>
            <Button onClick={() => leavePage.reset?.()}>Stay</Button>
            <Button variant="danger" onClick={() => leavePage.proceed?.()}>Discard and leave</Button>
          </>
        )}
      />
    </Drawer>
  )
}

function useWarnBeforeUnload(active: boolean) {
  useEffect(() => {
    if (!active) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [active])
}

function QuestionRemoveDialog({ item, authentication, dirty, onClose, onRemoved }: {
  item: QuestionResponse
  dirty: boolean
  authentication: ReturnType<typeof getAuthenticationGeneration>
  onClose: () => void
  onRemoved: () => void
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const active = useRef<AbortController | null>(null)
  useLayoutEffect(() => () => active.current?.abort(), [])

  async function confirm() {
    if (active.current || authentication !== getAuthenticationGeneration()) return
    const controller = new AbortController()
    active.current = controller
    setPending(true)
    setError(null)
    try {
      await removeQuestion(item.id, controller.signal)
      if (!controller.signal.aborted && authentication === getAuthenticationGeneration()) onRemoved()
    } catch (failure) {
      if (!controller.signal.aborted && authentication === getAuthenticationGeneration()) {
        setError(failure instanceof Error ? failure.message : 'Could not remove this question. Try again.')
      }
    } finally {
      if (active.current === controller) active.current = null
      if (!controller.signal.aborted) setPending(false)
    }
  }

  return (
    <Dialog open onClose={pending ? () => {} : onClose} title="Remove question?" tone="danger" size="sm"
      description="If this question is needed for an existing Exam or its history, it will be archived."
      footer={<>
        <Button disabled={pending} onClick={onClose}>Cancel</Button>
        <Button variant="danger" loading={pending} onClick={() => void confirm()}>Remove question</Button>
      </>}>
      <p className="line-clamp-2 wrap-anywhere">{item.text}</p>
      {dirty && <p>Unsaved changes will be discarded if the question is removed.</p>}
      {error && <Notice tone="error" title="Could not remove question">{error}</Notice>}
    </Dialog>
  )
}
