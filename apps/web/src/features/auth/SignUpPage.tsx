import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate } from 'react-router'
import { PasswordPolicy } from '@evalune/contracts'
import { Button, Checkbox, cx, Field, Icon, Input, Notice, PasswordInput } from '@evalune/ui'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { authApi } from './auth-api'
import { landingPath } from './landing'
import { OAuthButtons, OrDivider } from './OAuthButtons'

type FieldName = 'name' | 'email' | 'password' | 'acceptTerms'
type FieldErrors = Partial<Record<FieldName, string[]>>

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/
const RESEND_COOLDOWN_SECONDS = 60

const passwordLength = (password: string) => [...password.normalize('NFKC')].length
const lengthOk = (password: string) => {
  const length = passwordLength(password)
  return length >= PasswordPolicy.minLength && length <= PasswordPolicy.maxLength
}

export function SignUpPage() {
  const { state } = useSession()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [problem, setProblem] = useState<ApiError | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const [focusRequest, setFocusRequest] = useState(0)

  useEffect(() => {
    if (focusRequest > 0) formRef.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()
  }, [focusRequest])

  if (state.status === 'signed-in') return <Navigate to={landingPath(state.session.user)} replace />
  if (sentTo) return <CheckYourInbox email={sentTo} onChangeEmail={() => setSentTo(null)} />

  function onSubmit(event: FormEvent) {
    event.preventDefault()

    const found: FieldErrors = {}
    if (!name.trim()) found.name = ['Enter your full name.']
    else if (name.trim().length > 100) found.name = ['Use 100 characters at most.']
    if (!EMAIL_PATTERN.test(email.trim())) found.email = ['Enter a valid email address.']
    if (!lengthOk(password)) found.password = [`Use between ${PasswordPolicy.minLength} and ${PasswordPolicy.maxLength} characters.`]
    if (!acceptTerms) found.acceptTerms = ['Accept the Terms of Service to continue.']
    setErrors(found)
    if (Object.keys(found).length > 0) {
      setFocusRequest((n) => n + 1)
      return
    }
    void register()
  }

  async function register() {
    setProblem(null)
    setSubmitting(true)
    try {
      await authApi.register({ name: name.trim(), email: email.trim(), password, acceptTerms: true })
      setSentTo(email.trim().toLowerCase())
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.code === 'VALIDATION_FAILED') {
        setErrors(error.fieldErrors)
        setFocusRequest((n) => n + 1)
      } else setProblem(error)
    } finally {
      setSubmitting(false)
    }
  }

  const tooCommon = errors.password?.some((message) => message.includes('too common')) ?? false

  return (
    <>
      <title>Create your account · Evalune</title>
      <h1 className="text-[26px] font-semibold leading-8">Create your account</h1>
      <div className="mt-6">
        <OAuthButtons verb="Sign up" />
      </div>
      <OrDivider />
      <form ref={formRef} className="space-y-4" onSubmit={onSubmit} noValidate>
        {problem &&
          (problem.code === 'NETWORK_ERROR' ? (
            <Notice tone="warning" title="Can't reach Evalune" action={<Button size="sm" onClick={() => void register()}>Retry</Button>}>
              Check your connection. Nothing was submitted.
            </Notice>
          ) : (
            <Notice tone="error" title="Something went wrong">{problem.message}</Notice>
          ))}
        <Field label="Full name" error={errors.name}>
          <Input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Email" error={errors.email}>
          <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" error={errors.password}>
          <PasswordInput autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <ul className="mt-1 grid gap-1">
            <Rule status={lengthOk(password) ? 'met' : 'unmet'}>
              {PasswordPolicy.minLength} to {PasswordPolicy.maxLength} characters
            </Rule>
            <Rule status={tooCommon ? 'failed' : 'unknown'}>Not a commonly used password</Rule>
          </ul>
        </Field>
        <Checkbox
          checked={acceptTerms}
          onChange={setAcceptTerms}
          error={errors.acceptTerms?.[0]}
          label={
            <span>
              I accept the <Link to="/terms" className="text-ever underline">Terms of Service</Link> and{' '}
              <Link to="/privacy" className="text-ever underline">Privacy Policy</Link>
            </span>
          }
        />
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={submitting}>
          {submitting ? 'Creating your account' : 'Create account'}
        </Button>
      </form>
      <p className="mt-6 text-[14px] text-ink-2">
        Already have an account?{' '}
        <Link to="/sign-in" className="font-medium text-ever hover:underline">Sign in</Link>
      </p>
    </>
  )
}

type RuleStatus = 'met' | 'unmet' | 'failed' | 'unknown'

const RULE_LOOK: Record<RuleStatus, { color: string; icon: 'check' | 'x' | 'info'; spoken: string }> = {
  met: { color: 'text-leaf', icon: 'check', spoken: 'met' },
  unmet: { color: 'text-muted', icon: 'x', spoken: 'not met yet' },
  failed: { color: 'text-oxide', icon: 'x', spoken: 'not met' },
  unknown: { color: 'text-muted', icon: 'info', spoken: 'checked when you submit' },
}

function Rule({ status, children }: { status: RuleStatus; children: ReactNode }) {
  const look = RULE_LOOK[status]
  return (
    <li className={cx('flex items-center gap-1.5 text-meta', look.color)}>
      <Icon name={look.icon} size={13} />
      {children}
      <span className="sr-only">, {look.spoken}</span>
    </li>
  )
}

function CheckYourInbox({ email, onChangeEmail }: { email: string; onChangeEmail: () => void }) {
  const [cooldown, setCooldown] = useState(0)
  const [resent, setResent] = useState(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  async function resend() {
    setCooldown(RESEND_COOLDOWN_SECONDS)
    try {
      await authApi.resendVerification({ email })
      setResent(true)
    } catch {
      setCooldown(0)
    }
  }

  return (
    <div className="py-6 text-center">
      <title>Check your inbox · Evalune</title>
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-leaf-100 text-leaf">
        <Icon name="invite" />
      </span>
      <h1 className="mt-4 text-section font-semibold">Check your inbox</h1>
      <p className="mt-2 text-[14px] text-muted">
        We sent an email to <span className="font-medium text-ink">{email}</span> with the next step. Its link signs you in
        and expires in 24 hours.
      </p>
      {resent && (
        <div className="mt-4 text-left">
          <Notice tone="success" title="Sent again">If it doesn't arrive in a few minutes, check your spam folder.</Notice>
        </div>
      )}
      <div className="mt-6 flex flex-col gap-2">
        <Button variant="secondary" onClick={() => void resend()} disabled={cooldown > 0}>
          {cooldown > 0 ? `Resend email (${cooldown} s)` : 'Resend email'}
        </Button>
        <Button variant="tertiary" onClick={onChangeEmail}>Use a different email</Button>
      </div>
    </div>
  )
}
