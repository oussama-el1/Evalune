import { useCallback, useEffect, useState } from 'react'
import type { QuestionResponse } from '@evalune/contracts'
import { useBlocker } from 'react-router'
import { Button, ConfirmDialog, Dialog, Drawer, Spinner } from '@evalune/ui'
import { getAuthenticationGeneration } from '@/lib/api'
import { QuestionEditorNotices } from './QuestionEditorNotices'
import { QuestionForm } from './QuestionForm'
import { QuestionImageField } from './QuestionImageField'
import { QuestionPreviewDialog } from './QuestionPreviewDialog'
import { useQuestionEditor } from './use-question-editor'

/** Edits one saved question in a side panel, so the list behind it keeps its filters and page. A save closes it. */
export function QuestionEditDrawer(props: {
  questionId: string
  organizationId: string
  ownerId: string
  onClose: () => void
  onSaved: () => void
}) {
  return <QuestionEditPanel key={props.questionId} {...props} />
}

function QuestionEditPanel({ questionId, organizationId, ownerId, onClose, onSaved }: {
  questionId: string
  organizationId: string
  ownerId: string
  onClose: () => void
  onSaved: () => void
}) {
  const authentication = getAuthenticationGeneration()
  const validateResponse = useCallback((question: QuestionResponse) =>
    authentication === getAuthenticationGeneration() &&
    question?.id === questionId && question.organizationId === organizationId && question.ownerId === ownerId,
  [authentication, questionId, organizationId, ownerId])
  const editor = useQuestionEditor({ questionId, validateResponse })
  const { draft, images, loading, saving } = editor
  const [confirmClose, setConfirmClose] = useState(false)
  const [confirmReload, setConfirmReload] = useState(false)
  const [savedOnce, setSavedOnce] = useState(false)
  const unsaved = editor.dirty || editor.hasNewerEdits || images.upload.uploading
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
    <Drawer open onClose={requestClose} size="lg" title="Edit question" description="Question bank">
      <div className="space-y-4">
        {loading && (
          <p role="status" className="flex items-center gap-2 text-body text-muted"><Spinner /> Loading question…</p>
        )}
        <QuestionEditorNotices editor={editor} editing onReload={requestReload} />
        {!loading && draft && (
          <>
            <div className="flex justify-end">
              <Button size="sm" variant="tertiary" icon="eye" onClick={editor.openPreview}>Preview as student</Button>
            </div>
            <QuestionForm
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
