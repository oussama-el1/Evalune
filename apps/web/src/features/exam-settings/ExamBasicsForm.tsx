import { useId, type FormEvent } from 'react'
import { Button, Field, Icon, Input, Panel, Radio, Textarea, cx } from '@evalune/ui'
import type { BasicsDraft, BasicsErrors } from './exam-draft'

const examTypes = [
  { value: 'remote', label: 'Remote', icon: 'wifi', description: 'Students join from anywhere within a time window.' },
  { value: 'on_site', label: 'On-site', icon: 'pin', description: 'Fixed start in a room. Location, network, and room-code checks.' },
] as const

export function ExamBasicsForm({ draft, organizationName, errors, readOnly, saving, saveDisabled, submitLabel, onChange, onSubmit }: {
  draft: BasicsDraft
  organizationName: string
  errors: BasicsErrors
  readOnly: boolean
  saving: boolean
  saveDisabled: boolean
  submitLabel: string
  onChange: (changes: Partial<BasicsDraft>) => void
  onSubmit: () => void
}) {
  const typeGroup = useId()
  const typeError = `${typeGroup}-error`

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!saveDisabled && !readOnly && !saving) onSubmit()
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-6">
      <fieldset disabled={readOnly} className="min-w-0 space-y-6">
        <Panel title="Basics">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Title" error={errors.title}>
                <Input required value={draft.title} onChange={(event) => onChange({ title: event.target.value })} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Description" optional hint="Shown to students on the exam details page." error={errors.description}>
                <Textarea value={draft.description ?? ''} onChange={(event) => onChange({ description: event.target.value || null })} />
              </Field>
            </div>
            <Field label="Organization">
              <Input readOnly value={organizationName} />
            </Field>
            <Field label="Group" optional error={errors.group}>
              <Input value={draft.group ?? ''} onChange={(event) => onChange({ group: event.target.value || null })} />
            </Field>
          </div>
        </Panel>

        <Panel title="Where will students take it?">
          <fieldset aria-invalid={errors.type?.length ? true : undefined} aria-describedby={errors.type?.length ? typeError : undefined}>
            <legend className="sr-only">Exam type</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {examTypes.map(({ value, label, icon, description }) => (
                <div key={value} className={cx('rounded-lg border transition-colors [&>label]:h-full [&>label]:p-4', draft.type === value ? 'border-ever bg-ever-50' : 'border-line hover:border-line-strong')}>
                  <Radio
                    name={typeGroup}
                    checked={draft.type === value}
                    disabled={readOnly}
                    onChange={() => onChange({ type: value })}
                    label={<span className="inline-flex items-center gap-2 font-semibold"><Icon name={icon} size={16} className="text-ever" />{label}</span>}
                    desc={description}
                  />
                </div>
              ))}
            </div>
            {errors.type?.length && (
              <div id={typeError} className="mt-2 space-y-1 text-meta text-oxide">
                {errors.type.map((message) => <p key={message}>{message}</p>)}
              </div>
            )}
          </fieldset>
        </Panel>
      </fieldset>

      <div className="flex justify-end border-t border-line pt-5">
        <Button variant="primary" type="submit" loading={saving} disabled={readOnly || saveDisabled}>{submitLabel}</Button>
      </div>
    </form>
  )
}
