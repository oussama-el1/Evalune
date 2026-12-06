import { useId, useRef, useState, type FormEvent } from 'react'
import { ResultsVisibility, type PatchDraftExamResponse } from '@evalune/contracts'
import { Button, Notice, Panel, Radio } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { ExamBuilderLayout, ExamHydrationFeedback, hydrationAccessLost } from './ExamBuilderLayout'
import { ExamBuilderFooter, examSaveIntent } from './ExamBuilderFooter'
import { classifyDraftSaveFailure, DraftExamResponseError, updateDraftResults, type DraftSaveFailure } from './draft-exam-api'
import { ExamEditorLeaveDialog, useExamEditorNavigation } from './exam-editor-navigation'
import type { PersistedExamEditor } from './exam-hydration'

const choices = [
  { value: ResultsVisibility.score_only, label: 'Score only', description: 'Allow students to see their score.' },
  { value: ResultsVisibility.score_and_corrections, label: 'Score and corrections', description: 'Allow students to see their score and per-question corrections.' },
]

type SavedResults = {
  saved: Readonly<PatchDraftExamResponse>
  draft: ResultsVisibility
  lastHydratedExam: Readonly<PatchDraftExamResponse>
  failure: DraftSaveFailure<ResultsVisibility> | null
}

export function ExamResultsPage({ examId, hydration }: { examId: string; hydration: PersistedExamEditor }) {
  const toast = useToast()
  const group = useId()
  const [editor, setEditor] = useState<SavedResults | null>(null)
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const failure = editor?.failure
  const dirty = editor !== null && editor.draft !== editor.saved.resultsVisibility
  const uncertain = failure?.kind === 'uncertain'
  const needsRefresh = uncertain || failure?.kind === 'conflict'
  const loadFailure = hydration.state.status === 'error' ? hydration.state.failure : null
  const readOnly = failure?.kind === 'locked' || hydrationAccessLost(loadFailure)
  const saveBlocked = hydration.state.status === 'loading' || Boolean(loadFailure) || needsRefresh || readOnly
  const navigation = useExamEditorNavigation({ examId, step: 'results', examType: editor?.saved.type, protect: dirty || saving || uncertain, pending })

  if (hydration.state.status === 'ready' && hydration.state.snapshot.exam !== editor?.lastHydratedExam) {
    const exam = hydration.state.snapshot.exam
    // An uncertain write may have persisted the submitted choice before the teacher changed it back.
    const preserveChoice = editor && (dirty || (uncertain && editor.draft !== failure.submitted))
    setEditor({ saved: exam, draft: preserveChoice ? editor.draft : exam.resultsVisibility, lastHydratedExam: exam, failure: null })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const intent = examSaveIntent(event)
    if (!editor || saveBlocked || pending.current || navigation.acceptedLeave.current) return
    if (!dirty) {
      if (intent === 'next') navigation.requestAdvance('clean')
      return
    }
    const { saved, draft: submitted } = editor
    pending.current = true
    setSaving(true)
    try {
      const response = await hydration.write(() => updateDraftResults(saved, submitted))
      if (!navigation.mounted.current || navigation.acceptedLeave.current) return
      if (intent === 'next' && response.resultsVisibility !== submitted) throw new DraftExamResponseError('malformed', 'exam')
      setEditor((current) => current && {
        ...current,
        saved: response,
        draft: current.draft === submitted ? response.resultsVisibility : current.draft,
        failure: null,
      })
      toast.show({ tone: 'success', title: response.updatedAt === saved.updatedAt ? 'Draft is up to date' : 'Results visibility saved' })
      if (intent === 'next') navigation.requestAdvance('saved')
    } catch (error) {
      if (!navigation.mounted.current || navigation.acceptedLeave.current || (error instanceof ApiError && error.status === 401)) return
      setEditor((current) => current && { ...current, failure: classifyDraftSaveFailure(error, submitted) })
    } finally {
      pending.current = false
      if (navigation.mounted.current) setSaving(false)
      navigation.finishWrite()
    }
  }

  const fieldErrors = failure && editor?.draft === failure.submitted ? failure.fieldErrors.resultsVisibility : undefined
  const genericFailure = failure && !uncertain && (Object.keys(failure.fieldErrors).length === 0 ||
    Object.keys(failure.fieldErrors).some((key) => key !== 'resultsVisibility'))
  const recoveryAvailable = hydration.state.status !== 'loading' && !loadFailure

  return (
    <ExamBuilderLayout examId={examId} step="results" saved={editor?.saved ?? null} title={editor?.saved.title ?? 'Results visibility'} dirty={dirty}>
      <div className="space-y-4">
        <ExamHydrationFeedback state={hydration.state} retry={hydration.retry} hasSaved={Boolean(editor)} />
        {uncertain && (
          <Notice tone="warning" title="Save outcome unknown"
            action={recoveryAvailable && <Button onClick={hydration.retry}>Check saved draft</Button>}>
            Your changes may already be saved. Check the saved draft before trying again.
          </Notice>
        )}
        {genericFailure && (
          <Notice tone="error" title={readOnly ? 'Draft is read-only' : 'Could not save results visibility'}
            action={needsRefresh && recoveryAvailable && <Button onClick={hydration.retry}>Reload saved draft</Button>}>
            {failure.message}
          </Notice>
        )}
        {editor && (
          <form onSubmit={(event) => void save(event)} className="space-y-6">
            <Panel title="What students can see">
              <fieldset disabled={readOnly || navigation.waiting} aria-invalid={fieldErrors?.length ? true : undefined}
                aria-describedby={fieldErrors?.length ? `${group}-error` : undefined} className="min-w-0 space-y-3">
                <legend className="sr-only">Results visibility</legend>
                {choices.map(({ value, label, description }) => (
                  <Radio key={value} name={group} label={label} desc={description}
                    checked={editor.draft === value} disabled={readOnly || navigation.waiting}
                    onChange={() => setEditor((current) => current && { ...current, draft: value })} />
                ))}
                {Boolean(fieldErrors?.length) && (
                  <div id={`${group}-error`} role="alert" className="text-meta text-oxide">
                    {fieldErrors?.map((error) => <p key={error}>{error}</p>)}
                  </div>
                )}
              </fieldset>
              <div className="mt-5">
                <Notice tone="info" title="Results availability is managed separately">
                  This setting controls how much detail students may see when results are made available.
                </Notice>
              </div>
            </Panel>
            <ExamBuilderFooter examId={examId} step="results" examType={editor.saved.type} saving={saving}
              saveDisabled={!dirty || saveBlocked || navigation.waiting} nextDisabled={saveBlocked || navigation.waiting} />
          </form>
        )}
      </div>
      <ExamEditorLeaveDialog step="results" navigation={navigation} uncertain={saving || uncertain} />
    </ExamBuilderLayout>
  )
}
