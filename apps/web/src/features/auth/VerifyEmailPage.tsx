import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import type { CurrentUser } from '@evalune/contracts'
import { Button, Field, Input, Notice, Spinner } from '@evalune/ui'
import { StatusPage } from '@/features/public/StatusPage'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { authApi } from './auth-api'
import { landingPath } from './landing'
import { takeSignUpNext } from './pending-sign-up'

type View =
  | { kind: 'verifying' }
  | { kind: 'verified'; user: CurrentUser; next: string | null; isCurrent: () => boolean }
  | { kind: 'superseded' }
  | { kind: 'invalid' }
  | { kind: 'suspended' }
  | { kind: 'network' }

export function VerifyEmailPage() {
  const { refresh } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token'))
  const [view, setView] = useState<View>(token ? { kind: 'verifying' } : { kind: 'invalid' })
  const started = useRef(false)

  const confirm = useCallback(async () => {
    if (!token) return
    setView({ kind: 'verifying' })
    try {
      const confirmation = await authApi.confirmEmail({ token })
      if (!confirmation?.isCurrent()) return setView({ kind: 'superseded' })
      await refresh()
      if (!confirmation.isCurrent()) return setView({ kind: 'superseded' })
      setView({ kind: 'verified', ...confirmation, next: takeSignUpNext(confirmation.user.email) })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.code === 'ACCOUNT_SUSPENDED') setView({ kind: 'suspended' })
      else if (error.code === 'NETWORK_ERROR') setView({ kind: 'network' })
      else setView({ kind: 'invalid' })
    }
  }, [token, refresh])

  useEffect(() => {
    if (location.hash) navigate(location.pathname, { replace: true })
    if (started.current) return
    started.current = true
    void confirm()
  }, [])

  if (view.kind === 'superseded' || (view.kind === 'verified' && !view.isCurrent())) {
    return <StatusPage icon="user" title="Continue to Evalune" body="Continue with your current session or sign in again."
      actions={<Link to="/sign-in" className="text-[14px] font-medium text-ever hover:underline">Continue</Link>} />
  }

  switch (view.kind) {
    case 'verifying':
      return (
        <div role="status" className="mx-auto flex max-w-[440px] flex-col items-center gap-3 py-16 text-center text-ever">
          <title>Confirming your email · Evalune</title>
          <Spinner size={24} />
          <p className="text-[14px] text-ink-2">Confirming your email…</p>
        </div>
      )
    case 'verified':
      return (
        <StatusPage
          tone="success"
          icon="check"
          title="Email verified"
          body="Your account is active and you are signed in."
          actions={
            <Button variant="primary" onClick={() => {
              if (view.isCurrent()) navigate(landingPath(view.user, view.next), { replace: true })
            }}>
              Continue
            </Button>
          }
        />
      )
    case 'suspended':
      return (
        <StatusPage
          tone="error"
          icon="lock"
          title="This account is locked"
          body="Your email is confirmed, but an administrator suspended this account. Contact support@evalune.com with your account email."
          actions={<Link to="/" className="text-[14px] font-medium text-ever hover:underline">Go home</Link>}
        />
      )
    case 'network':
      return (
        <StatusPage
          tone="error"
          icon="wifi"
          title="Can't reach Evalune"
          body="Check your connection and try again. Your link still works."
          actions={<Button variant="primary" onClick={() => void confirm()}>Retry</Button>}
        />
      )
    case 'invalid':
      return <InvalidLink />
  }
}

function InvalidLink() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter a valid email address.')
    setError(undefined)
    setSending(true)
    try {
      await authApi.resendVerification({ email: email.trim() })
      setSent(true)
    } catch (e) {
      setError(resendErrorMessage(e))
    } finally {
      setSending(false)
    }
  }

  return (
    <StatusPage
      tone="error"
      icon="link"
      title="This link is invalid or has expired"
      body="Links work once and expire after 24 hours, and a newer email replaces older links. Ask for a new one."
      actions={
        <div className="w-full text-left">
          {sent ? (
            // Neutral (A14): the same words whether or not the address has an account waiting.
            <Notice tone="success" title="Check your inbox">
              If this address has an account waiting for confirmation, a new link is on its way.
            </Notice>
          ) : (
            <form className="space-y-3" onSubmit={onSubmit} noValidate>
              <Field label="Email" error={error}>
                <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Button type="submit" variant="primary" className="w-full" loading={sending}>
                Send a new link
              </Button>
            </form>
          )}
          <p className="mt-4 text-center text-[14px] text-ink-2">
            Already confirmed? <Link to="/sign-in" className="font-medium text-ever hover:underline">Sign in</Link>
          </p>
        </div>
      }
    />
  )
}

function resendErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Try again.'
  if (error.code === 'NETWORK_ERROR') return "Can't reach Evalune. Try again."
  if (error.code === 'TOO_MANY_REQUESTS') return error.message
  return 'Something went wrong. Try again.'
}
