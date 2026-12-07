import { useEffect, useState } from 'react'
import { useBlocker, useParams } from 'react-router'
import { Button, ConfirmDialog, Dialog, IconButton, PageHeader, Panel, Spinner } from '@evalune/ui'
import { useFollowOrganization } from '@/features/organizations/follow-organization'
import { useSession } from '@/lib/session'
import { QuestionEditorNotices } from './QuestionEditorNotices'
import { QuestionForm } from './QuestionForm'
import { QuestionImageField } from './QuestionImageField'
import { QuestionPreviewDialog } from './QuestionPreviewDialog'
import { useQuestionEditor } from './use-question-editor'

/** /teacher/questions/:questionId/edit. New questions are created in the Question Bank and the Exam Builder. */
export function QuestionEditorPage() {
  const { questionId = '' } = useParams<'questionId'>()
  return <QuestionEditor key={questionId} questionId={questionId} />
}

function QuestionEditor({ questionId }: { questionId: string }) {
  const { state: session } = useSession()
  const [confirmReload, setConfirmReload] = useState(false)
  const editor = useQuestionEditor({ questionId })
  const {
    question, draft, dirty, saving, hasNewerEdits, loading, saveDisabled, errors, readOnly,
    reload, changeDraft, save, images, preview, openPreview, closePreview, onPreviewImageError,
  } = editor
  useFollowOrganization(question?.organizationId, 'question')
  const { upload } = images
  const shouldProtectDraft = dirty || hasNewerEdits || upload.uploading
  const owningOrganization = question && session.status === 'signed-in'
    ? session.session.organizations.find(({ id }) => id === question.organizationId)
    : null
  const organizationName = owningOrganization?.name

  const blocker = useBlocker(shouldProtectDraft)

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

  function requestReload() {
    if (shouldProtectDraft) setConfirmReload(true)
    else reload()
  }

  return (
    <div className="mx-auto max-w-[680px]">
      <PageHeader
        title="Edit question"
        description={organizationName ?? (question ? 'Question bank' : undefined)}
      />

      {loading ? (
        <Panel>
          <p role="status" className="flex items-center gap-2 text-body text-muted"><Spinner /> Loading question…</p>
        </Panel>
      ) : (
        <div className="space-y-4">
          <QuestionEditorNotices editor={editor} editing onReload={requestReload} />
          {draft && (
            <Panel
              title="Question"
              actions={<IconButton icon="eye" label="Preview as student" onClick={openPreview} />}
            >
              <QuestionForm
                draft={draft}
                errors={errors}
                readOnly={readOnly}
                saving={saving}
                saveDisabled={saveDisabled}
                imageField={(
                  <QuestionImageField
                    savedId={images.savedId}
                    draftId={images.draftId}
                    saved={images.saved}
                    staged={images.staged}
                    upload={upload}
                    readOnly={readOnly}
                    errors={[...new Set([...(errors.imageFileId ?? []), ...(errors.fileId ?? [])])]}
                    onChange={images.onChange}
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
        question={preview}
        onClose={closePreview}
        onImageError={onPreviewImageError}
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
        onConfirm={() => {
          setConfirmReload(false)
          reload()
        }}
        title="Reload the saved question?"
        body="Your unsaved changes will be discarded once the saved question loads."
        confirmLabel="Discard and reload"
        cancelLabel="Keep editing"
        danger
      />
    </div>
  )
}
