import { useRef, useState, type FormEvent } from 'react'
import type { PatchDraftExamResponse } from '@evalune/contracts'
import { Button, Field, Input, Notice, Panel } from '@evalune/ui'
import { formatMoment, nominalExamEnding } from '@/components/exam/exam-dates'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { ExamBuilderLayout, ExamHydrationFeedback, hydrationAccessLost } from './ExamBuilderLayout'
import { ExamBuilderFooter, examSaveIntent } from './ExamBuilderFooter'
import { classifyDraftSaveFailure, updateDraftSchedule, type DraftSaveFailure } from './draft-exam-api'
import { ExamEditorLeaveDialog, useExamEditorNavigation } from './exam-editor-navigation'
import type { PersistedExamEditor } from './exam-hydration'
import {
  browserOffset, browserTimeZone, currentScheduleErrors, DEFAULT_LATE_JOIN_MINUTES, discardedScheduleField, localTimeFromInstant, MAX_MINUTES, prepareSchedule, rebaseSchedule, scheduleFields, scheduleFromExam,
  type LocalTime, type MinuteInput, type ScheduleDraft, type ScheduleErrors,
} from './schedule-draft'

type SavedSchedule = {
  saved: Readonly<PatchDraftExamResponse>
  draft: ScheduleDraft
  lastHydratedExam: Readonly<PatchDraftExamResponse>
  failure: DraftSaveFailure<ScheduleDraft> | null
  discardedField: ReturnType<typeof discardedScheduleField>
  discardedOnSave: boolean
}

export function ExamSchedulePage({ examId, hydration }: { examId: string; hydration: PersistedExamEditor }) {
  const toast = useToast()
  const [editor, setEditor] = useState<SavedSchedule | null>(null)
  const [saving, setSaving] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const pending = useRef(false)
  const [timeZone] = useState(browserTimeZone)
  const failure = editor?.failure
  const prepared = editor && prepareSchedule(editor.saved, editor.draft)
  const dirty = Boolean(prepared && (Object.keys(prepared.patch).length || Object.keys(prepared.errors).length))
  const uncertain = failure?.kind === 'uncertain'
  const needsRefresh = uncertain || failure?.kind === 'conflict'
  const loadFailure = hydration.state.status === 'error' ? hydration.state.failure : null
  const readOnly = failure?.kind === 'locked' || hydrationAccessLost(loadFailure)
  const saveBlocked = hydration.state.status === 'loading' || Boolean(loadFailure) || needsRefresh || readOnly
  const navigation = useExamEditorNavigation({
    examId, step: 'schedule', protect: dirty || saving || uncertain, pending, reviewAfterSave: editor?.discardedOnSave,
  })

  if (hydration.state.status === 'ready' && hydration.state.snapshot.exam !== editor?.lastHydratedExam) {
    const exam = hydration.state.snapshot.exam
    let draft = scheduleFromExam(exam, timeZone)
    let discardedField: SavedSchedule['discardedField'] = editor?.discardedField ?? null
    if (editor) {
      const reference = scheduleFromExam(editor.saved, timeZone)
      discardedField = discardedScheduleField(editor.saved.type, exam.type, reference, editor.draft) ?? discardedField
      draft = rebaseSchedule(exam, reference, editor.draft, editor.saved.type, draft)
      if (uncertain) draft = rebaseSchedule(exam, failure.submitted, editor.draft, editor.saved.type, draft)
    }
    setEditor({ saved: exam, draft, lastHydratedExam: exam, failure: null, discardedField, discardedOnSave: false })
  }

  function change(changes: Partial<ScheduleDraft>) {
    setEditor((current) => current && { ...current, draft: { ...current.draft, ...changes } })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const intent = examSaveIntent(event)
    if (!editor || !prepared || saveBlocked || pending.current || navigation.acceptedLeave.current || (!dirty && intent === 'draft')) return
    setAttempted(true)
    if (Object.keys(prepared.errors).length) return
    if (!dirty) {
      navigation.requestAdvance('clean')
      return
    }
    const { saved, draft: submitted } = editor
    pending.current = true
    setSaving(true)
    try {
      const response = await hydration.write(() => updateDraftSchedule(saved, prepared.patch))
      if (!navigation.mounted.current || navigation.acceptedLeave.current) return
      setEditor((current) => {
        if (!current) return current
        const discarded = discardedScheduleField(saved.type, response.type, submitted, current.draft)
        return {
          ...current, saved: response, draft: rebaseSchedule(response, submitted, current.draft, saved.type), failure: null,
          discardedField: discarded ?? current.discardedField,
          discardedOnSave: discarded !== null,
        }
      })
      setAttempted(false)
      toast.show({ tone: 'success', title: response.updatedAt === saved.updatedAt ? 'Draft is up to date' : 'Schedule saved' })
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

  const serverErrors = failure && editor ? currentScheduleErrors(failure.fieldErrors, failure.submitted, editor.draft, editor.saved.type) : {}
  const errors = { ...serverErrors, ...(attempted ? prepared?.errors : {}) }
  const genericFailure = failure && !uncertain && (Object.keys(failure.fieldErrors).length === 0 ||
    Object.keys(failure.fieldErrors).some((field) => !editor || !scheduleFields(editor.saved.type).some((key) => key === field)))
  const recoveryAvailable = hydration.state.status !== 'loading' && !loadFailure

  return (
    <ExamBuilderLayout examId={examId} step="schedule" saved={editor?.saved ?? null} title={editor?.saved.title ?? 'Exam schedule'} dirty={dirty}>
      <div className="space-y-4">
        <ExamHydrationFeedback state={hydration.state} retry={hydration.retry} hasSaved={Boolean(editor)} />
        {editor?.discardedField && (
          <Notice tone="warning" title="The exam type changed">
            {editor.discardedField === 'windowEndsAt'
              ? 'Your unsaved window closing time was discarded because it only applies to Remote exams.'
              : 'Your unsaved late-join allowance was discarded because it only applies to On-site exams.'}
          </Notice>
        )}
        {uncertain && (
          <Notice tone="warning" title="Save outcome unknown"
            action={recoveryAvailable && <Button onClick={hydration.retry}>Check saved draft</Button>}>
            Your changes may already be saved. Check the saved draft before trying again.
          </Notice>
        )}
        {genericFailure && (
          <Notice tone="error" title={readOnly ? 'Draft is read-only' : 'Could not save the schedule'}
            action={needsRefresh && recoveryAvailable && <Button onClick={hydration.retry}>Reload saved draft</Button>}>
            {failure.message}
            {editor?.saved.type === 'on_site' && failure.fieldErrors.windowEndsAt?.map((message) => <p key={message}>{message}</p>)}
          </Notice>
        )}
        {Object.keys(errors).length > 0 && <Notice tone="error" title="Check the highlighted fields before saving." />}
        {editor && prepared && (
          <form noValidate onSubmit={(event) => void save(event)} className="space-y-6">
            <ScheduleFields editor={editor} times={prepared.times} errors={errors} timeZone={timeZone} readOnly={readOnly || navigation.waiting} onChange={change} />
            <ExamBuilderFooter examId={examId} step="schedule" saving={saving}
              saveDisabled={saveBlocked || navigation.waiting || !dirty} nextDisabled={saveBlocked || navigation.waiting} />
          </form>
        )}
      </div>
      <ExamEditorLeaveDialog step="schedule" navigation={navigation} uncertain={saving || uncertain} />
    </ExamBuilderLayout>
  )
}

function ScheduleFields({ editor: { saved, draft }, times, errors, timeZone, readOnly, onChange }: {
  editor: SavedSchedule
  times: ReturnType<typeof prepareSchedule>['times']
  errors: ScheduleErrors
  timeZone: string
  readOnly: boolean
  onChange: (changes: Partial<ScheduleDraft>) => void
}) {
  const remote = saved.type === 'remote'
  const nominalEnd = nominalExamEnding(saved.windowStartsAt, saved.durationMinutes)
  const derived = !remote && saved.windowEndsAt ? localTimeFromInstant(saved.windowEndsAt, timeZone) : null
  const derivedText = derived?.preferred ? `${derived.value.replace('T', ' ')} ${derived.utc ? 'UTC' : browserOffset(derived.preferred, timeZone)}` : 'Not set'
  return (
    <fieldset disabled={readOnly} className="min-w-0">
      <Panel title={remote ? 'Remote window' : 'On-site fixed start'} sub={`Browser time zone: ${timeZone}`}>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <LocalDateField label={remote ? 'Window opens' : 'Start time'} field={draft.windowStartsAt} time={times.windowStartsAt}
            errors={errors.windowStartsAt} onChange={(windowStartsAt) => onChange({ windowStartsAt })} />
          {remote && times.windowEndsAt && (
            <LocalDateField label="Window closes" field={draft.windowEndsAt} time={times.windowEndsAt}
              errors={errors.windowEndsAt} onChange={(windowEndsAt) => onChange({ windowEndsAt })} />
          )}
          <MinutesField label="Duration (minutes)" field={draft.durationMinutes}
            errors={errors.durationMinutes} onChange={(durationMinutes) => onChange({ durationMinutes })} />
          {!remote && (
            <>
              <MinutesField label="Late join (minutes)" hint={`Leave blank to use the server default of ${DEFAULT_LATE_JOIN_MINUTES} minutes. Enter at least 1 minute and no more than the duration.`} field={draft.lateJoinMinutes}
                errors={errors.lateJoinMinutes} onChange={(lateJoinMinutes) => onChange({ lateJoinMinutes })} />
              <Field label="Saved entry closes" hint="The server calculates this from the saved start and late-join allowance.">
                <Input readOnly className="font-mono" value={derivedText} />
              </Field>
              <Field label="Saved scheduled ending" hint="Scheduled opening plus duration.">
                <Input readOnly className="font-mono" value={nominalEnd ? formatMoment(nominalEnd) : 'Not set'} />
              </Field>
            </>
          )}
        </div>
        <div className="mt-5">
          <Notice tone="info" title="The server keeps time">
            {remote
              ? 'The window controls when students may start. Each attempt can continue past the window close for its allowed duration.'
              : 'Answering time begins at the scheduled opening. Students may enter before entry closes, with less time if they arrive late. Teacher-granted extra time can extend an individual deadline.'}
          </Notice>
        </div>
      </Panel>
    </fieldset>
  )
}

function LocalDateField({ label, field, time, errors, onChange }: {
  label: string
  field: LocalTime
  time: ReturnType<typeof prepareSchedule>['times']['windowStartsAt']
  errors?: string[]
  onChange: (value: LocalTime) => void
}) {
  const selected = time.candidates.find((instant) => instant === field.preferred) ?? ''
  return (
    <div className="min-w-0 space-y-2">
      <Field label={field.utc ? `${label} (UTC)` : label} optional error={errors}>
        <Input type="datetime-local" step="0.001" className="min-w-0 font-mono" value={field.value}
          onChange={({ currentTarget }) => onChange({ ...field, value: currentTarget.value, badInput: currentTarget.validity.badInput })} />
      </Field>
      {time.candidates.length > 1 && (
        <label className="flex flex-col gap-1 text-meta text-ink-2">
          {label} occurrence
          <select className="min-h-10 rounded-lg border border-line-strong bg-surface px-2 focus-visible:outline-ever"
            value={selected} onChange={(event) => onChange({ ...field, preferred: event.target.value || null })}>
            <option value="">Choose an occurrence</option>
            {time.candidates.map((instant, index) => (
              <option key={instant} value={instant}>{index + 1}. {browserOffset(instant, field.zone)}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}

function MinutesField({ label, hint, field, errors, onChange }: {
  label: string
  hint?: string
  field: MinuteInput
  errors?: string[]
  onChange: (value: MinuteInput) => void
}) {
  return (
    <Field label={label} optional hint={hint} error={errors}>
      <Input type="number" min={1} max={MAX_MINUTES} step={1} className="font-mono" value={field.value}
        onChange={({ currentTarget }) => onChange({ value: currentTarget.value, badInput: currentTarget.validity.badInput })} />
    </Field>
  )
}
