import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { Button, Checkbox, Field, Input, Notice, PasswordInput } from '@evalune/ui'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { authApi } from './auth-api'
import { landingPath, withNext } from './landing'
import { OAuthButtons, OrDivider } from './OAuthButtons'

type FieldErrors = { email?: string[]; password?: string[] }

type Problem =
  | { kind: 'invalid' | 'suspended' | 'network' | 'other'; message?: string }
  | { kind: 'paused'; minutes: number }
  | { kind: 'not-verified'; resent: boolean }

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/

export function SignInPage() {
  const { state, refresh } = useSession()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = params.get('next')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [problem, setProblem] = useState<Problem | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const [focusRequest, setFocusRequest] = useState(0)

  // After a refused submit, move focus to the first wrong field, so keyboard and screen-reader users land on the problem.
  useEffect(() => {
    if (focusRequest > 0) formRef.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()
  }, [focusRequest])

  // Already signed in.
  if (state.status === 'signed-in') return <Navigate to={landingPath(state.session.user, next)} replace />

  async function signIn() {
    setProblem(null)
    setSubmitting(true)
    try {
      const login = await authApi.login({ email, password, rememberMe })
      if (!login?.isCurrent()) return
      await refresh() // the header and the guards learn about the new session
      if (login.isCurrent()) navigate(landingPath(login.user, next), { replace: true })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.code === 'VALIDATION_FAILED') {
        setErrors(error.fieldErrors)
        setFocusRequest((n) => n + 1)
      }
      else setProblem(problemFrom(error))
    } finally {
      setSubmitting(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const found: FieldErrors = {}
    if (!EMAIL_PATTERN.test(email.trim())) found.email = ['Enter an email address like name@school.edu.']
    if (!password) found.password = ['Enter your password.']
    setErrors(found)
    if (Object.keys(found).length > 0) {
      setFocusRequest((n) => n + 1)
      return
    }
    void signIn()
  }

  async function resendLink() {
    await authApi.resendVerification({ email })
    setProblem({ kind: 'not-verified', resent: true })
  }

  return (
    <>
      <title>Sign in · Evalune</title>
      <h1 className="text-[26px] font-semibold leading-8 tracking-[-0.01em]">Sign in to Evalune</h1>
      <p className="mt-1 text-[14px] text-muted">Use the account your school or 42 campus gave you.</p>
      <div className="mt-6">
        <OAuthButtons next={next} />
      </div>
      <OrDivider />
      <form ref={formRef} className="space-y-4" onSubmit={onSubmit} noValidate>
        {problem && <ProblemNotice problem={problem} onRetry={() => void signIn()} onResend={() => void resendLink()} />}
        <Field label="Email" error={errors.email}>
          <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" error={errors.password}>
          <PasswordInput autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <div className="flex items-center justify-between gap-4">
          <Checkbox checked={rememberMe} onChange={setRememberMe} label="Remember me for 30 days" />
          <Link to="/forgot-password" className="text-[14px] font-medium text-ever hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={submitting}>
          {submitting ? 'Signing in' : 'Sign in'}
        </Button>
      </form>
      <p className="mt-6 text-[14px] text-ink-2">
        New to Evalune?{' '}
        <Link to={withNext('/sign-up', next)} className="font-medium text-ever hover:underline">
          Create an account
        </Link>
      </p>
    </>
  )
}

function problemFrom(error: ApiError): Problem {
  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      return { kind: 'invalid' }
    case 'ACCOUNT_SUSPENDED':
      return { kind: 'suspended' }
    case 'EMAIL_NOT_VERIFIED':
      return { kind: 'not-verified', resent: false }
    case 'TOO_MANY_ATTEMPTS':
      return { kind: 'paused', minutes: Math.max(1, Math.ceil((error.retryAfterSeconds ?? 900) / 60)) }
    case 'NETWORK_ERROR':
      return { kind: 'network' }
    default:
      return { kind: 'other', message: error.message }
  }
}

function ProblemNotice({ problem, onRetry, onResend }: { problem: Problem; onRetry: () => void; onResend: () => void }): ReactNode {
  switch (problem.kind) {
    case 'invalid':
      return (
        <Notice tone="error" title="Email or password is incorrect">
          Check both and try again. After 5 failed attempts, sign-in is paused for 15 minutes.
        </Notice>
      )
    case 'suspended':
      return (
        <Notice tone="error" title="This account is locked">
          An administrator suspended this account. Contact support@evalune.com with your account email.
        </Notice>
      )
    case 'not-verified':
      return problem.resent ? (
        <Notice tone="success" title="A new link is on its way">
          Open it from your inbox to confirm your email; it signs you in. It expires in 24 hours.
        </Notice>
      ) : (
        <Notice tone="warning" title="Confirm your email first" action={<Button size="sm" onClick={onResend}>Resend the link</Button>}>
          Open the link we sent when you created your account.
        </Notice>
      )
    case 'paused':
      return (
        <Notice tone="error" title="Sign-in is paused">
          Too many failed attempts. Try again in {problem.minutes} {problem.minutes === 1 ? 'minute' : 'minutes'}, or{' '}
          <Link to="/forgot-password" className="font-medium text-ever underline">reset your password</Link>.
        </Notice>
      )
    case 'network':
      return (
        <Notice tone="warning" title="Can't reach Evalune" action={<Button size="sm" onClick={onRetry}>Retry</Button>}>
          Check your connection. Nothing was submitted.
        </Notice>
      )
    case 'other':
      return <Notice tone="error" title="Something went wrong">{problem.message}</Notice>
  }
}
