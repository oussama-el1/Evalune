import { useState } from 'react'
import { ConfirmDialog, Drawer } from '@evalune/ui'
import { QuestionForm } from '@/features/question-editor/QuestionForm'
import { sameDraft, type QuestionDraft } from '@/features/question-editor/question-draft'

/** Edits one preview row with the question editor's own form. Apply only changes the preview. */
export function ImportRowDrawer({ editing, onApply, onClose }: {
  editing: { title: string; draft: QuestionDraft } | null
  onApply: (draft: QuestionDraft) => void
  onClose: () => void
}) {
  if (!editing) return null
  return <RowEditor key={editing.title} title={editing.title} initial={editing.draft} onApply={onApply} onClose={onClose} />
}

function RowEditor({ title, initial, onApply, onClose }: {
  title: string
  initial: QuestionDraft
  onApply: (draft: QuestionDraft) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [confirmClose, setConfirmClose] = useState(false)

  function requestClose() {
    if (sameDraft(draft, initial)) onClose()
    else setConfirmClose(true)
  }

  return (
    <Drawer open onClose={requestClose} size="lg" title={title} description="Changes stay in the preview until you save the questions.">
      <QuestionForm
        draft={draft}
        errors={{}}
        readOnly={false}
        saving={false}
        saveDisabled={false}
        imageField={null}
        submitLabel="Apply"
        onChange={setDraft}
        onSave={() => onApply(draft)}
      />
      <ConfirmDialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        onConfirm={onClose}
        title="Discard your changes to this question?"
        body="The question goes back to how it was before you opened it."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        danger
      />
    </Drawer>
  )
}
