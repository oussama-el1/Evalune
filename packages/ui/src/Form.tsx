import {
  createContext,
  useContext,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react'
import { cx } from './cx'
import { Icon } from './Icon'

/*
 * Form controls (prototype: src/components/ui.tsx). Owner: Member 1 ("Inputs & form validation" in
 * reference/figma-make/docs/SHARED_COMPONENTS.md); used by every member's forms.
 *
 * Accessibility: a <Field> gives its control an id and links its hint or error to it
 * (aria-describedby, aria-invalid), so a screen reader reading the input also reads the problem.
 */

interface FieldContextValue {
  id: string
  describedBy?: string
  invalid: boolean
}

const FieldContext = createContext<FieldContextValue | null>(null)

/** A label, one control, and a hint or error messages under it. */
export function Field({ label, hint, error, optional, children }: {
  label: string
  hint?: string
  /** One message or several (an API 422 gives `fieldErrors.<name>` as a list). */
  error?: string | string[]
  optional?: boolean
  children: ReactNode
}) {
  const id = useId()
  const messages = typeof error === 'string' ? [error] : (error ?? [])
  const invalid = messages.length > 0
  const describedBy = invalid ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[14px] font-medium text-ink">
        {label}
        {optional && <span className="ml-1 font-normal text-muted">Optional</span>}
      </label>
      <FieldContext.Provider value={{ id, describedBy, invalid }}>{children}</FieldContext.Provider>
      {invalid ? (
        <div id={`${id}-error`} className="flex flex-col gap-0.5">
          {messages.map((message) => (
            <p key={message} className="flex items-center gap-1.5 text-meta text-oxide">
              <Icon name="alert" size={14} />
              {message}
            </p>
          ))}
        </div>
      ) : (
        hint && <p id={`${id}-hint`} className="text-meta text-muted">{hint}</p>
      )}
    </div>
  )
}

const inputClasses =
  'h-10 w-full rounded-lg border bg-surface px-3 text-[14px] text-ink placeholder:text-muted/80 transition-colors duration-150 focus:outline-none focus:border-ever focus:ring-2 focus:ring-ever/15 disabled:bg-canvas disabled:text-muted read-only:bg-canvas read-only:text-ink-2'

type InputProps = InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }

/** A text input. Inside a <Field> it gets its id, aria-invalid and aria-describedby automatically. */
export function Input({ invalid, className, ...rest }: InputProps) {
  const field = useContext(FieldContext)
  const isInvalid = invalid ?? field?.invalid ?? false
  return (
    <input
      id={field?.id}
      aria-describedby={field?.describedBy}
      {...rest}
      aria-invalid={isInvalid || undefined}
      className={cx(inputClasses, isInvalid ? 'border-oxide' : 'border-line-strong', className)}
    />
  )
}

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }

export function Textarea({ invalid, className, rows = 4, ...rest }: TextareaProps) {
  const field = useContext(FieldContext)
  const isInvalid = invalid ?? field?.invalid ?? false
  return (
    <textarea
      id={field?.id}
      aria-describedby={field?.describedBy}
      rows={rows}
      {...rest}
      aria-invalid={isInvalid || undefined}
      className={cx(inputClasses, 'h-auto py-2 leading-6', isInvalid ? 'border-oxide' : 'border-line-strong', className)}
    />
  )
}

export function PasswordInput({ className, ...rest }: Omit<InputProps, 'type'>) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input {...rest} type={visible ? 'text' : 'password'} className={cx('pr-11', className)} />
      <button
        type="button"
        aria-label="Show password"
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
        className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ever"
      >
        <Icon name={visible ? 'eyeOff' : 'eye'} size={18} />
      </button>
    </div>
  )
}

/** A checkbox with its label, and an optional error under it (e.g. "Accept the Terms…"). */
export function Checkbox({ checked, onChange, label, error, disabled }: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: ReactNode
  error?: string
  disabled?: boolean
}) {
  const errorId = useId()
  return (
    <div>
      <label className={cx('inline-flex cursor-pointer select-none items-center gap-2.5 text-[14px]', disabled && 'cursor-not-allowed opacity-50')}>
        <span className="relative inline-flex">
          <input
            type="checkbox"
            className="peer sr-only"
            checked={checked}
            disabled={disabled}
            onChange={(event) => onChange(event.target.checked)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
          />
          <span
            aria-hidden="true"
            className={cx(
              'flex h-[18px] w-[18px] items-center justify-center rounded-[4px] border transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-ever peer-focus-visible:ring-offset-2',
              checked ? 'border-ever bg-ever text-white' : error ? 'border-oxide bg-surface' : 'border-line-strong bg-surface',
            )}
          >
            {checked && (
              <svg width="12" height="12" viewBox="0 0 12 12">
                <path d="M2.5 6.2L5 8.5l4.5-5" stroke="currentColor" strokeWidth="1.75" fill="none" strokeLinecap="square" />
              </svg>
            )}
          </span>
        </span>
        <span>{label}</span>
      </label>
      {error && (
        <p id={errorId} className="mt-1 flex items-center gap-1 text-meta text-oxide">
          <Icon name="alert" size={13} />
          {error}
        </p>
      )}
    </div>
  )
}
