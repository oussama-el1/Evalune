import { Button, Notice } from '@evalune/ui'
import type { useQuestionEditor } from './use-question-editor'

type QuestionEditorState = ReturnType<typeof useQuestionEditor>

/** Load, archive, suspension and save problems, shown above the question form. */
export function QuestionEditorNotices({ editor, editing, onReload }: {
  editor: QuestionEditorState
  editing: boolean
  onReload: () => void
}) {
  const { loadError, archived, suspended, suspensionMessage, saveError, showSaveError, saveOutcomeUnknown, conflict, accessLost } = editor

  return (
    <>
      {loadError && loadError.status !== 401 && (
        <Notice tone="error" title={loadError.status === 404 ? 'Question unavailable' : "Couldn't load the question"}>
          <p>{loadError.status === 404 ? 'This question is missing or you no longer have access.' : loadError.message}</p>
          <Button className="mt-2" size="sm" onClick={onReload}>
            Retry loading
          </Button>
        </Notice>
      )}
      {archived && <Notice title="Archived question">You can view this question here.</Notice>}
      {suspended && (
        <Notice tone="error" title="Organization suspended">
          <p>{suspensionMessage}</p>
          {editing && <Button className="mt-2" size="sm" onClick={onReload}>Reload question</Button>}
        </Notice>
      )}
      {saveError && showSaveError && (
        <Notice tone="error" title={conflict ? 'Save conflict' : "Couldn't save the question"}>
          <p>{saveError.message}</p>
          {!editing && saveOutcomeUnknown && (
            <p className="mt-1">The question may already have been created. Saving again could create a duplicate.</p>
          )}
          {saveError.status === 422 && Object.entries(editor.fieldErrors).filter(([key]) => !(key in editor.errors)).map(([key, messages]) => (
            <p key={key}>{messages.join(' ')}</p>
          ))}
          {editing && (conflict || accessLost) && (
            <Button className="mt-2" size="sm" onClick={onReload}>
              Reload question
            </Button>
          )}
        </Notice>
      )}
    </>
  )
}
