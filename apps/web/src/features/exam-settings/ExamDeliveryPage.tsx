import { useId, useRef, useState, type FormEvent } from 'react'
import type { PatchDraftExamResponse } from '@evalune/contracts'
import { Button, Field, Input, Notice, Panel, Switch } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { ExamBuilderLayout, ExamHydrationFeedback, hydrationAccessLost } from './ExamBuilderLayout'
import { ExamBuilderFooter, examSaveIntent } from './ExamBuilderFooter'
import { currentDeliveryErrors, deliveryFromExam, MAX_DRAW_COUNT, prepareDelivery, rebaseDelivery, type DeliveryDraft } from './delivery-draft'
import { classifyDraftSaveFailure, updateDraftDelivery, type DraftSaveFailure } from './draft-exam-api'
import { ExamEditorLeaveDialog, useExamEditorNavigation } from './exam-editor-navigation'
import type { PersistedExamEditor } from './exam-hydration'

type SavedDelivery = {
  saved: Readonly<PatchDraftExamResponse>
  draft: DeliveryDraft
  lastHydratedExam: Readonly<PatchDraftExamResponse>
  failure: DraftSaveFailure<DeliveryDraft> | null
}

export function ExamDeliveryPage({ examId, hydration }: { examId: string; hydration: PersistedExamEditor }) {
  const toast = useToast()
  const [editor, setEditor] = useState<SavedDelivery | null>(null)
  const [saving, setSaving] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const pending = useRef(false)
  const failure = editor?.failure
  const prepared = editor && prepareDelivery(editor.saved, editor.draft)
  const dirty = Boolean(prepared && (prepared.invalidDrawCount || Object.keys(prepared.patch).length > 0))
  const uncertain = failure?.kind === 'uncertain'
  const needsRefresh = uncertain || failure?.kind === 'conflict'
  const loadFailure = hydration.state.status === 'error' ? hydration.state.failure : null
  const readOnly = failure?.kind === 'locked' || hydrationAccessLost(loadFailure)
  const saveBlocked = hydration.state.status === 'loading' || Boolean(loadFailure) || needsRefresh || readOnly
  const navigation = useExamEditorNavigation({ examId, step: 'delivery', protect: dirty || saving || uncertain, pending })

  if (hydration.state.status === 'ready' && hydration.state.snapshot.exam !== editor?.lastHydratedExam) {
    const exam = hydration.state.snapshot.exam
    let draft = deliveryFromExam(exam)
    if (editor) {
      draft = rebaseDelivery(draft, deliveryFromExam(editor.saved), editor.draft)
      if (uncertain) draft = rebaseDelivery(draft, failure.submitted, editor.draft)
    }
    setEditor({ saved: exam, draft, lastHydratedExam: exam, failure: null })
  }

  function change(changes: Partial<DeliveryDraft>) {
    setEditor((current) => current && { ...current, draft: { ...current.draft, ...changes } })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const intent = examSaveIntent(event)
    if (!editor || !prepared || saveBlocked || pending.current || navigation.acceptedLeave.current || (!dirty && intent === 'draft')) return
    setAttempted(true)
    if (prepared.invalidDrawCount) return
    if (!dirty) {
      navigation.requestAdvance('clean')
      return
    }
    const { saved, draft: submitted } = editor
    pending.current = true
    setSaving(true)
    try {
      const response = await hydration.write(() => updateDraftDelivery(saved, prepared.patch))
      if (!navigation.mounted.current || navigation.acceptedLeave.current) return
      setEditor((current) => current && {
        ...current, saved: response, draft: rebaseDelivery(deliveryFromExam(response), submitted, current.draft), failure: null,
      })
      setAttempted(false)
      toast.show({ tone: 'success', title: response.updatedAt === saved.updatedAt ? 'Draft is up to date' : 'Delivery settings saved' })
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

  const serverErrors = editor && failure ? currentDeliveryErrors(failure.fieldErrors, failure.submitted, editor.draft) : {}
  const drawError = attempted && prepared?.invalidDrawCount
    ? 'Enter a whole number from 1 to 2,147,483,647, or leave it blank.'
    : serverErrors.drawCount
  const genericFailure = failure && !uncertain && (Object.keys(failure.fieldErrors).length === 0 ||
    Object.keys(failure.fieldErrors).some((key) => !editor || !Object.hasOwn(editor.draft, key)))
  const recoveryAvailable = hydration.state.status !== 'loading' && !loadFailure
  const selectedCount = hydration.state.status === 'ready' ? hydration.state.snapshot.questionIds.length : undefined

  return (
    <ExamBuilderLayout examId={examId} step="delivery" saved={editor?.saved ?? null} title={editor?.saved.title ?? 'Question delivery'} dirty={dirty}>
      <div className="space-y-4">
        <ExamHydrationFeedback state={hydration.state} retry={hydration.retry} hasSaved={Boolean(editor)} />
        {uncertain && (
          <Notice tone="warning" title="Save outcome unknown"
            action={recoveryAvailable && <Button onClick={hydration.retry}>Check saved draft</Button>}>
            Your changes may already be saved. Check the saved draft before trying again.
          </Notice>
        )}
        {genericFailure && (
          <Notice tone="error" title={readOnly ? 'Draft is read-only' : 'Could not save delivery settings'}
            action={needsRefresh && recoveryAvailable && <Button onClick={hydration.retry}>Reload saved draft</Button>}>
            {failure.message}
          </Notice>
        )}
        {(drawError || serverErrors.shuffleQuestions || serverErrors.shuffleOptions) && (
          <Notice tone="error" title="Check the highlighted fields before saving." />
        )}
        {editor && (
          <form noValidate onSubmit={(event) => void save(event)} className="space-y-6">
            <fieldset disabled={readOnly || navigation.waiting} className="min-w-0">
              <Panel title="Question delivery">
                <div className="divide-y divide-line">
                  <DeliveryToggle label="Shuffle questions" desc="Randomize the order of questions."
                    checked={editor.draft.shuffleQuestions} errors={serverErrors.shuffleQuestions}
                    disabled={readOnly || navigation.waiting} onChange={(shuffleQuestions) => change({ shuffleQuestions })} />
                  <DeliveryToggle label="Shuffle answer options" desc="Randomize the order of answer options."
                    checked={editor.draft.shuffleOptions} errors={serverErrors.shuffleOptions}
                    disabled={readOnly || navigation.waiting} onChange={(shuffleOptions) => change({ shuffleOptions })} />
                  <div className="pt-4 sm:max-w-sm">
                    <Field label="Questions per attempt" optional error={drawError} hint={`Draw this many questions from the saved selection. Leave blank to draw all selected questions. ${selectedCount === undefined
                      ? 'Saved selection count unavailable.'
                      : `Saved selection: ${selectedCount} ${selectedCount === 1 ? 'question' : 'questions'}.`}`}>
                      <Input type="number" min={1} max={MAX_DRAW_COUNT} step={1} className="font-mono"
                        value={editor.draft.drawCount.value}
                        onInput={({ currentTarget }) => {
                          // Native number inputs can report partial input without a changed value.
                          if (currentTarget.value === editor.draft.drawCount.value &&
                            currentTarget.validity.badInput !== Boolean(editor.draft.drawCount.badInput)) {
                            change({ drawCount: { value: currentTarget.value, badInput: currentTarget.validity.badInput } })
                          }
                        }}
                        onChange={({ currentTarget }) => change({ drawCount: { value: currentTarget.value, badInput: currentTarget.validity.badInput } })} />
                    </Field>
                  </div>
                </div>
              </Panel>
            </fieldset>
            <ExamBuilderFooter examId={examId} step="delivery" saving={saving}
              saveDisabled={saveBlocked || navigation.waiting || !dirty} nextDisabled={saveBlocked || navigation.waiting} />
          </form>
        )}
      </div>
      <ExamEditorLeaveDialog step="delivery" navigation={navigation} uncertain={saving || uncertain} />
    </ExamBuilderLayout>
  )
}

function DeliveryToggle({ label, desc, checked, errors, disabled, onChange }: {
  label: string
  desc: string
  checked: boolean
  errors?: string[]
  disabled: boolean
  onChange: (checked: boolean) => void
}) {
  const errorId = useId()
  return (
    <div className="py-4 first:pt-0" role={errors?.length ? 'group' : undefined}
      aria-label={errors?.length ? label : undefined} aria-describedby={errors?.length ? errorId : undefined}>
      <Switch label={label} desc={desc} checked={checked} disabled={disabled} onChange={onChange} />
      {errors?.length ? <div id={errorId} className="mt-1 text-meta text-oxide">
        {errors.map((error) => <p key={error}>{error}</p>)}
      </div> : null}
    </div>
  )
}
