import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { Button, Field, Input, Notice } from '@evalune/ui'
import { ApiError } from '@/lib/api'
import { authApi } from './auth-api'

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/

function emailFrom(state: unknown): string {
  return typeof state === 'object' && state !== null && 'email' in state && typeof state.email === 'string' ? state.email : ''
}

export function ForgotPasswordPage() {
  const location = useLocation()
  const [email, setEmail] = useState(() => emailFrom(location.state))
  const [error, setError] = useState<string | undefined>()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [network, setNetwork] = useState(false)

  async function send() {
    setSending(true)
    setNetwork(false)
    try {
      await authApi.forgotPassword({ email: email.trim() })
      setSentTo(email.trim().toLowerCase())
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.code === 'VALIDATION_FAILED') setError(e.fieldErrors.email?.[0] ?? e.message)
      else setNetwork(true)
    } finally {
      setSending(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!EMAIL_PATTERN.test(email.trim())) return setError('Enter a valid email address.')
    setError(undefined)
    void send()
  }

  if (sentTo) {
    return (
      <>
        <title>Reset link sent · Evalune</title>
        <Notice tone="success" title="Reset link sent">
          If an account exists for {sentTo}, a link arrives within a few minutes. It expires in 1 hour.
        </Notice>
        <Link to="/sign-in" className="mt-5 inline-block text-[14px] font-medium text-ever hover:underline">
          Back to sign in
        </Link>
      </>
    )
  }

  return (
    <>
      <title>Reset your password · Evalune</title>
      <h1 className="text-[26px] font-semibold leading-8">Reset your password</h1>
      <p className="mt-1 text-[14px] text-muted">
        Accounts created with Google or 42 do not have a password. Sign in with that provider instead.
      </p>
      <form className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
        {network && (
          <Notice tone="warning" title="Can't reach Evalune" action={<Button size="sm" onClick={() => void send()}>Retry</Button>}>
            Check your connection. Nothing was submitted.
          </Notice>
        )}
        <Field label="Email" error={error}>
          <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" className="w-full" loading={sending}>
          Send reset link
        </Button>
      </form>
      <Link to="/sign-in" className="mt-5 inline-block text-[14px] font-medium text-ever hover:underline">
        Back to sign in
      </Link>
    </>
  )
}
