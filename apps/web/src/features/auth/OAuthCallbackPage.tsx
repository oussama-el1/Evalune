import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import type { OAuthErrorCode, OAuthProviderSegment } from '@evalune/contracts'
import { Button, buttonClasses, EvaluneMark, Field, Notice, PasswordInput } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { authApi } from './auth-api'
import { landingPath } from './landing'
import { FortyTwoMark, GoogleMark, oauthLinkStartHref, oauthStartHref } from './OAuthButtons'

interface Provider {
  segment: OAuthProviderSegment
  name: 'Google' | '42'
}

/** /oauth/{google|42}/{outcome} */
export function OAuthCallbackPage() {
  const params = useParams()
  const [query] = useSearchParams()
  const provider = providerFrom(params.provider)
  const next = query.get('next')
  const linkMode = query.get('mode') === 'link'
  if (!provider) return <Navigate to="/404" replace />

  switch (params.outcome) {
    case 'success':
      return linkMode ? <Linked provider={provider} /> : <SigningIn provider={provider} next={next} />
    case 'confirm':
      return <ConfirmAccount provider={provider} next={next} />
    case 'denied':
      return <Denied provider={provider} linkMode={linkMode} />
    case 'error':
      return <SignInError provider={provider} code={query.get('code')} linkMode={linkMode} />
    default:
      return <Navigate to="/404" replace />
  }
}

function providerFrom(segment: string | undefined): Provider | null {
  if (segment === 'google') return { segment: 'google', name: 'Google' }
  if (segment === '42') return { segment: '42', name: '42' }
  return null
}

function SigningIn({ provider, next }: { provider: Provider; next: string | null }) {
  const { refresh } = useSession()
  const navigate = useNavigate()
  const [problem, setProblem] = useState<'signed-out' | 'unavailable' | null>(null)

  const load = useCallback(async () => {
    setProblem(null)
    const state = await refresh()
    if (state.status === 'signed-in') navigate(landingPath(state.session.user, next), { replace: true })
    else setProblem(state.status === 'signed-out' ? 'signed-out' : 'unavailable')
  }, [refresh, navigate, next])

  useEffect(() => {
    void load()
  }, [load])

  if (problem === 'signed-out') {
    return (
      <>
        <title>Sign-in didn't finish · Evalune</title>
        <Notice tone="error" title="You're not signed in">
          The {provider.name} sign-in didn't finish. Start again.
        </Notice>
        <Actions provider={provider} />
      </>
    )
  }
  if (problem === 'unavailable') {
    return (
      <>
        <title>Can't reach Evalune · Evalune</title>
        <Notice tone="warning" title="Can't reach Evalune" action={<Button size="sm" onClick={() => void load()}>Retry</Button>}>
          Check your connection. You are signed in; we just couldn't load your account.
        </Notice>
      </>
    )
  }
  return (
    <>
      <title>Signing in · Evalune</title>
      <div className="flex items-center justify-center gap-4 py-4" aria-hidden="true">
        <ProviderMark provider={provider} />
        <span className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className="anim-pulse h-1.5 w-1.5 rounded-full bg-ever" style={{ animationDelay: `${i * 0.2}s` }} />
          ))}
        </span>
        <EvaluneMark />
      </div>
      <h1 className="text-center text-section font-semibold">Signing you in with {provider.name}</h1>
      <p className="mt-1 text-center text-[14px] text-muted">This usually takes a second.</p>
    </>
  )
}

function ConfirmAccount({ provider, next }: { provider: Provider; next: string | null }) {
  const { refresh } = useSession()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [fieldError, setFieldError] = useState<string[] | undefined>()
  const [problem, setProblem] = useState<ApiError | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function confirm() {
    setProblem(null)
    setSubmitting(true)
    try {
      const confirmation = await authApi.confirmOAuth({ password })
      if (!confirmation?.isCurrent()) return
      await refresh()
      if (confirmation.isCurrent()) navigate(landingPath(confirmation.user, next), { replace: true })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.code === 'INVALID_CREDENTIALS') setFieldError(['Incorrect password. After 5 failed attempts, sign-in is paused for 15 minutes.'])
      else if (error.code === 'VALIDATION_FAILED') setFieldError(error.fieldErrors.password)
      else setProblem(error)
    } finally {
      setSubmitting(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!password) {
      setFieldError(['Enter your password.'])
      return
    }
    setFieldError(undefined)
    void confirm()
  }

  if (problem?.code === 'OAUTH_CONFIRM_EXPIRED') {
    return (
      <>
        <title>Link expired · Evalune</title>
        <Notice tone="warning" title="This request has expired">
          More than 10 minutes passed, or it was already used. Start again with {provider.name}.
        </Notice>
        <Actions provider={provider} />
      </>
    )
  }

  return (
    <>
      <title>Link your {provider.name} account · Evalune</title>
      <h1 className="text-section font-semibold">Link your {provider.name} account?</h1>
      <p className="mt-2 text-[14px] text-muted">
        An Evalune account already uses the email of this {provider.name} account. Enter its password once to link{' '}
        {provider.name} sign-in. Next time, {provider.name} signs you in directly.
      </p>
      <form className="mt-5 space-y-4" onSubmit={onSubmit} noValidate>
        {problem && <ConfirmProblem problem={problem} onRetry={() => void confirm()} />}
        <Field label="Evalune password" error={fieldError}>
          <PasswordInput autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Link to="/forgot-password" className="inline-block text-[14px] font-medium text-ever hover:underline">
          Forgot password?
        </Link>
        <div className="flex gap-2">
          <Button type="submit" variant="primary" loading={submitting}>
            {submitting ? 'Linking' : 'Link accounts'}
          </Button>
          <LinkButton to="/sign-in">Cancel</LinkButton>
        </div>
      </form>
    </>
  )
}

function ConfirmProblem({ problem, onRetry }: { problem: ApiError; onRetry: () => void }): ReactNode {
  switch (problem.code) {
    case 'TOO_MANY_ATTEMPTS': {
      const minutes = Math.max(1, Math.ceil((problem.retryAfterSeconds ?? 900) / 60))
      return (
        <Notice tone="error" title="Sign-in is paused">
          Too many failed attempts. Try again in {minutes} {minutes === 1 ? 'minute' : 'minutes'}, or{' '}
          <Link to="/forgot-password" className="font-medium text-ever underline">reset your password</Link>.
        </Notice>
      )
    }
    case 'ACCOUNT_SUSPENDED':
      return <SuspendedNotice />
    case 'NETWORK_ERROR':
      return (
        <Notice tone="warning" title="Can't reach Evalune" action={<Button size="sm" onClick={onRetry}>Retry</Button>}>
          Check your connection. Nothing was submitted.
        </Notice>
      )
    default:
      return <Notice tone="error" title="Something went wrong">{problem.message}</Notice>
  }
}

function Linked({ provider }: { provider: Provider }) {
  const toast = useToast()
  const navigate = useNavigate()
  const done = useRef(false)

  useEffect(() => {
    if (done.current) return
    done.current = true
    toast.show({ tone: 'success', title: `${provider.name} account linked`, body: `You can now sign in with ${provider.name}.` })
    navigate('/profile', { replace: true })
  }, [toast, navigate, provider.name])

  return <p className="text-[14px] text-muted" role="status">Linking your {provider.name} account…</p>
}

function Denied({ provider, linkMode }: { provider: Provider; linkMode: boolean }) {
  return (
    <>
      <title>Permission not granted · Evalune</title>
      <Notice tone="warning" title="Permission was not granted">
        You cancelled the {provider.name} consent screen, so nothing was {linkMode ? 'linked' : 'shared with Evalune'}.
      </Notice>
      <Actions provider={provider} linkMode={linkMode} retryLabel="Try again" otherLabel={linkMode ? undefined : 'Use email instead'} />
    </>
  )
}

interface ErrorText {
  title: string
  body: string
  retry: boolean
}

function errorText(code: OAuthErrorCode, provider: Provider): ErrorText {
  switch (code) {
    case 'OAUTH_STATE_MISMATCH':
      return { title: 'This sign-in has expired', body: 'It took more than 10 minutes, or it was started in another tab. Start again.', retry: true }
    case 'OAUTH_PROVIDER_ERROR':
      return { title: `${provider.name} returned an error`, body: `We couldn't confirm your identity with ${provider.name}. Try again in a moment.`, retry: true }
    case 'OAUTH_EMAIL_NOT_VERIFIED':
      return { title: `Your ${provider.name} email isn't verified`, body: `Verify it in your ${provider.name} account first, or sign in with email.`, retry: false }
    case 'OAUTH_USE_OTHER_PROVIDER':
      return { title: 'This account uses another sign-in', body: 'An Evalune account already uses this email and signs in with a different Google or 42 account. Use that one.', retry: false }
    case 'OAUTH_ALREADY_LINKED':
      return { title: `This ${provider.name} account can't be linked`, body: `It is already linked to another Evalune account, or yours already has a ${provider.name} sign-in.`, retry: false }
    case 'OAUTH_NOT_CONFIGURED':
      return { title: `${provider.name} sign-in isn't available`, body: 'It is not set up on this server. Sign in with email instead.', retry: false }
    case 'ACCOUNT_SUSPENDED':
      return { title: 'This account is locked', body: 'An administrator suspended this account. Contact support@evalune.com with your account email.', retry: false }
  }
}

const ERROR_CODES: readonly string[] = [
  'OAUTH_STATE_MISMATCH',
  'OAUTH_PROVIDER_ERROR',
  'OAUTH_EMAIL_NOT_VERIFIED',
  'OAUTH_USE_OTHER_PROVIDER',
  'OAUTH_NOT_CONFIGURED',
  'OAUTH_ALREADY_LINKED',
  'ACCOUNT_SUSPENDED',
] satisfies OAuthErrorCode[]

function isOAuthErrorCode(code: string | null): code is OAuthErrorCode {
  return code !== null && ERROR_CODES.includes(code)
}

function SignInError({ provider, code, linkMode }: { provider: Provider; code: string | null; linkMode: boolean }) {
  const known = isOAuthErrorCode(code)
  const text = known
    ? errorText(code, provider)
    : { title: "Sign-in didn't finish", body: `Start again from ${linkMode ? 'your profile' : 'the sign-in page'}.`, retry: true }
  return (
    <>
      <title>{`${text.title} · Evalune`}</title>
      <Notice tone="error" title={text.title}>
        {text.body}
        {known && (
          <span className="mt-1 block text-meta text-muted">
            Code <span className="font-mono">{code}</span>
          </span>
        )}
      </Notice>
      <Actions provider={provider} linkMode={linkMode} retry={text.retry} />
    </>
  )
}

function SuspendedNotice() {
  return (
    <Notice tone="error" title="This account is locked">
      An administrator suspended this account. Contact support@evalune.com with your account email.
    </Notice>
  )
}

function Actions({ provider, linkMode = false, retry = true, retryLabel = `Try again with ${provider.name}`, otherLabel }: {
  provider: Provider
  linkMode?: boolean
  retry?: boolean
  retryLabel?: string
  otherLabel?: string
}) {
  const retryHref = linkMode ? oauthLinkStartHref(provider.segment) : oauthStartHref(provider.segment)
  return (
    <div className="mt-5 flex flex-wrap gap-2">
      {retry && (
        <a href={retryHref} className={buttonClasses({ variant: 'primary' })}>
          {retryLabel}
        </a>
      )}
      <LinkButton to={linkMode ? '/profile' : '/sign-in'} variant={retry ? 'secondary' : 'primary'}>
        {otherLabel ?? (linkMode ? 'Back to your profile' : 'Back to sign in')}
      </LinkButton>
    </div>
  )
}

function ProviderMark({ provider }: { provider: Provider }) {
  return provider.segment === 'google' ? <GoogleMark /> : <span className="text-ink"><FortyTwoMark /></span>
}
