import { useEffect, useRef, useState } from 'react'
import { Link, useBlocker, useNavigate, useParams } from 'react-router'
import { Button, ConfirmDialog, Dialog, IconButton, Notice, PageHeader, Panel, Spinner } from '@evalune/ui'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { useFollowOrganization } from '@/features/organizations/follow-organization'
import { useSession } from '@/lib/session'
import { QuestionEditorNotices } from './QuestionEditorNotices'
import { QuestionForm } from './QuestionForm'
import { QuestionImageField } from './QuestionImageField'
import { QuestionPreviewDialog } from './QuestionPreviewDialog'
import { useQuestionEditor, type QuestionEditorSeed } from './use-question-editor'

export function QuestionEditorPage() {
  const { questionId } = useParams<'questionId'>()
  const [created, setCreated] = useState<QuestionEditorSeed | null>(null)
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
  initial: QuestionEditorSeed | null
  onCreated: (created: QuestionEditorSeed) => void
}) {
  const navigate = useNavigate()
  const organization = useCurrentOrganization()
  const { state: session } = useSession()
  const [creationOrganization] = useState(() => organization)
  const [confirmReload, setConfirmReload] = useState(false)
  const canonicalPath = useRef<string | null>(null)
  const editor = useQuestionEditor({ questionId, creationOrganizationId: creationOrganization?.id, initial })
  const {
    question, draft, dirty, saving, hasNewerEdits, loading, saveDisabled, errors, readOnly,
    reload, changeDraft, save, images, preview, openPreview, closePreview, onPreviewImageError,
  } = editor
  useFollowOrganization(questionId ? question?.organizationId : undefined, 'question')
  const { upload, snapshot: imageSnapshot } = images
  const shouldProtectDraft = dirty || hasNewerEdits || upload.uploading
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
    // Let a newer upload settle before handing the draft to the canonical edit route.
    if (questionId || !question || !draft || upload.uploading || canonicalPath.current) return
    const path = `/teacher/questions/${encodeURIComponent(question.id)}/edit`
    canonicalPath.current = path
    onCreated({ question, draft, images: imageSnapshot(), uploadFailure: upload.failure })
    void navigate(path, { replace: true })
  }, [questionId, question, draft, upload.uploading, upload.failure, imageSnapshot, onCreated, navigate])

  function requestReload() {
    if (shouldProtectDraft) setConfirmReload(true)
    else reload()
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
          <QuestionEditorNotices editor={editor} editing={Boolean(questionId)} onReload={requestReload} />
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
