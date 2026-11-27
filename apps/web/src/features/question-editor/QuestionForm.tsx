import { useId, type FormEvent } from 'react'
import { Difficulty, QuestionType } from '@evalune/contracts'
import { Button, Checkbox, Field, Icon, IconButton, Input, Segmented, Textarea, cx } from '@evalune/ui'
import {
  changeQuestionType, MAX_OPTIONS, MIN_OPTIONS, moveOption, newOption, removeOption,
  type ChoiceDraft, type QuestionDraft, type QuestionErrors,
} from './question-draft'

const types = [
  { value: QuestionType.qcm_single, label: 'Single choice' },
  { value: QuestionType.qcm_multiple, label: 'Multiple choice' },
  { value: QuestionType.short, label: 'Short answer' },
]

const difficulties = [
  { value: Difficulty.easy, label: 'Easy' },
  { value: Difficulty.medium, label: 'Medium' },
  { value: Difficulty.hard, label: 'Hard' },
]

const letter = (index: number) => String.fromCharCode(65 + index)

export function QuestionForm({ draft, errors, readOnly, saving, saveDisabled, onChange, onSave }: {
  draft: QuestionDraft
  errors: QuestionErrors
  readOnly: boolean
  saving: boolean
  saveDisabled: boolean
  onChange: (draft: QuestionDraft) => void
  onSave: () => void
}) {
  const typeErrorsId = useId()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!readOnly && !saving && !saveDisabled) onSave()
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      {Object.keys(errors).length > 0 && (
        <p role="alert" className="text-meta text-oxide">Check the highlighted fields before saving.</p>
      )}
      <fieldset disabled={readOnly} className="min-w-0 space-y-5">
        <fieldset aria-describedby={errors.type ? typeErrorsId : undefined} className="min-w-0">
          <legend className="mb-1.5 text-[14px] font-medium text-ink">Type</legend>
          {readOnly ? (
            <p className="text-body text-ink">{types.find(({ value }) => value === draft.type)?.label}</p>
          ) : (
            <Segmented
              label="Question type"
              className="flex w-full flex-wrap"
              options={types}
              value={draft.type}
              onChange={(type) => onChange(changeQuestionType(draft, type))}
            />
          )}
          <Messages id={typeErrorsId} messages={errors.type} />
        </fieldset>

        <Field label="Question text" error={errors.text}>
          <Textarea required value={draft.text} onChange={(event) => onChange({ ...draft, text: event.target.value })} />
        </Field>

        {draft.type === QuestionType.short ? (
          <>
            <Field label="Reference answer" hint="Visible to teachers only." error={errors.referenceAnswer}>
              <Textarea required value={draft.referenceAnswer} onChange={(event) => onChange({ ...draft, referenceAnswer: event.target.value })} />
            </Field>
            <Field label="Grading notes" optional error={errors.gradingNotes}>
              <Textarea value={draft.gradingNotes} onChange={(event) => onChange({ ...draft, gradingNotes: event.target.value })} />
            </Field>
          </>
        ) : (
          <ChoiceOptions draft={draft} errors={errors} readOnly={readOnly} onChange={onChange} />
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Points" error={errors.points}>
            <Input required inputMode="decimal" className="font-mono" value={draft.pointsText} onChange={(event) => onChange({ ...draft, pointsText: event.target.value })} />
          </Field>
          <DifficultyField value={draft.difficulty} errors={errors.difficulty} onChange={(difficulty) => onChange({ ...draft, difficulty })} />
          <Field label="Tags" hint={'Separate tags with commas. Use \\, within a tag.'} error={errors.tags}>
            <Input value={draft.tagsText} onChange={(event) => onChange({ ...draft, tagsText: event.target.value })} />
          </Field>
        </div>
      </fieldset>
      {!readOnly && (
        <div className="flex justify-end pt-1">
          <Button type="submit" variant="primary" loading={saving} disabled={saveDisabled}>Save question</Button>
        </div>
      )}
    </form>
  )
}

function ChoiceOptions({ draft, errors, readOnly, onChange }: {
  draft: ChoiceDraft
  errors: QuestionErrors
  readOnly: boolean
  onChange: (draft: ChoiceDraft) => void
}) {
  const errorsId = useId()
  const single = draft.type === QuestionType.qcm_single
  const optionErrors = [...(errors.options ?? []), ...(errors.correctOptionIds ?? [])]

  function markCorrect(id: string) {
    if (single) {
      onChange({ ...draft, correctOptionIds: [id] })
      return
    }
    const selected = new Set(draft.correctOptionIds)
    if (selected.has(id)) selected.delete(id)
    else selected.add(id)
    onChange({ ...draft, correctOptionIds: draft.options.map((option) => option.id).filter((optionId) => selected.has(optionId)) })
  }

  return (
    <fieldset aria-describedby={optionErrors.length ? errorsId : undefined} className="min-w-0">
      <legend className="mb-2 text-[14px] font-medium text-ink">
        Options <span className="font-normal text-muted">· Mark {single ? 'the correct answer' : 'every correct answer'} · Teacher only</span>
      </legend>
      <ol className="space-y-2">
        {draft.options.map((option, index) => {
          const label = letter(index)
          const correct = draft.correctOptionIds.includes(option.id)
          const path = `options.${index}`
          const fieldErrors = [...(errors[path] ?? []), ...(errors[`${path}.text`] ?? []), ...(errors[`${path}.id`] ?? [])]
          return (
            <li key={option.id} className="flex items-start gap-2">
              <button
                type="button"
                aria-label={`Option ${label} is correct`}
                aria-pressed={correct}
                disabled={readOnly}
                onClick={() => markCorrect(option.id)}
                className={cx(
                  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border font-mono text-meta',
                  correct ? 'border-leaf bg-leaf text-white' : 'border-line-strong text-muted enabled:hover:border-ink-2',
                )}
              >
                {correct ? <Icon name="check" size={16} /> : label}
              </button>
              <div className="min-w-0 flex-1 [&>div>label]:sr-only">
                <Field label={`Option ${label}`} error={fieldErrors}>
                  <Input
                    required
                    value={option.text}
                    onChange={(event) => onChange({
                      ...draft,
                      options: draft.options.map((entry) => entry.id === option.id ? { ...entry, text: event.target.value } : entry),
                    })}
                  />
                </Field>
              </div>
              {!readOnly && (
                <div className="flex shrink-0 items-center pt-1">
                  <IconButton icon="chevronU" size="sm" label={`Move option ${label} up`} disabled={index === 0} onClick={() => onChange(moveOption(draft, index, -1))} />
                  <IconButton icon="chevronD" size="sm" label={`Move option ${label} down`} disabled={index === draft.options.length - 1} onClick={() => onChange(moveOption(draft, index, 1))} />
                  <IconButton icon="trash" size="sm" label={`Remove option ${label}`} disabled={draft.options.length <= MIN_OPTIONS} onClick={() => onChange(removeOption(draft, option.id))} />
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {!readOnly && draft.options.length < MAX_OPTIONS && (
        <Button variant="tertiary" size="sm" icon="plus" className="mt-2" onClick={() => onChange({ ...draft, options: [...draft.options, newOption()] })}>
          Add option {letter(draft.options.length)}
        </Button>
      )}
      <Messages id={errorsId} messages={optionErrors} />
      {draft.type === QuestionType.qcm_multiple && (
        <div className="mt-3">
          <Checkbox
            checked={draft.partialCredit}
            disabled={readOnly}
            label="Allow partial credit"
            error={errors.partialCredit?.join(' ')}
            onChange={(partialCredit) => onChange({ ...draft, partialCredit })}
          />
        </div>
      )}
    </fieldset>
  )
}

function DifficultyField({ value, errors, onChange }: {
  value: Difficulty
  errors?: string[]
  onChange: (difficulty: Difficulty) => void
}) {
  const id = useId()
  const invalid = Boolean(errors?.length)
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[14px] font-medium text-ink">Difficulty</label>
      <select
        id={id}
        value={value}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={(event) => {
          const difficulty = difficulties.find((option) => option.value === event.target.value)
          if (difficulty) onChange(difficulty.value)
        }}
        className={cx(
          'h-10 w-full rounded-lg border bg-surface px-2.5 text-[14px] text-ink focus:border-ever focus:ring-2 focus:ring-ever/15 focus:outline-none disabled:bg-canvas disabled:text-muted',
          invalid ? 'border-oxide' : 'border-line-strong',
        )}
      >
        {difficulties.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
      </select>
      <Messages id={`${id}-error`} messages={errors} />
    </div>
  )
}

function Messages({ id, messages }: { id: string; messages?: string[] }) {
  if (!messages?.length) return null
  return (
    <ul id={id} className="mt-1 space-y-0.5 text-meta text-oxide">
      {[...new Set(messages)].map((message) => <li key={message}>{message}</li>)}
    </ul>
  )
}
