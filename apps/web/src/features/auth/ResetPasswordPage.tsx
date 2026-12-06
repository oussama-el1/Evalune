import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Button, Field, Notice, PasswordInput } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { authApi } from './auth-api'
import { isTooCommon, PASSWORD_LENGTH_MESSAGE, PasswordChecklist, passwordLengthOk } from './PasswordChecklist'

type FieldErrors = { password?: string[]; confirm?: string[] }

/**
 * The page the reset email links to: /reset-password#token=… (A24). Prototype: AuthResetPassword.
 * A reset signs out every session and does not sign in: the user then signs in with the new password.
 */
export function ResetPasswordPage() {
  const { refresh } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  // Read once, then removed from the address bar and history (same as /verify-email).
  const [token] = useState(() => new URLSearchParams(location.hash.slice(1)).get('token'))
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [outcome, setOutcome] = useState<'form' | 'done' | 'invalid'>(token ? 'form' : 'invalid')
  const [network, setNetwork] = useState(false)
  const [saving, setSaving] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const [focusRequest, setFocusRequest] = useState(0)

  useEffect(() => {
    if (location.hash) navigate(location.pathname, { replace: true })
  }, [])

  useEffect(() => {
    if (focusRequest > 0) formRef.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()
  }, [focusRequest])

  const mismatch = confirm.length > 0 && confirm !== password

  async function save() {
    if (!token) return
    setSaving(true)
    setNetwork(false)
    try {
      await authApi.resetPassword({ token, password })
      await refresh() // every session was signed out, maybe this browser's too
      setOutcome('done')
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.code === 'TOKEN_INVALID') setOutcome('invalid')
      else if (e.code === 'VALIDATION_FAILED') {
        if (e.fieldErrors.token) return setOutcome('invalid')
        setErrors({ password: e.fieldErrors.password })
        setFocusRequest((n) => n + 1)
      } else setNetwork(true)
    } finally {
      setSaving(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const found: FieldErrors = {}
    if (!passwordLengthOk(password)) found.password = [PASSWORD_LENGTH_MESSAGE]
    if (confirm !== password) found.confirm = ['Passwords do not match.']
    setErrors(found)
    if (Object.keys(found).length > 0) return setFocusRequest((n) => n + 1)
    void save()
  }

  if (outcome === 'done') {
    return (
      <>
        <title>Password updated · Evalune</title>
        <Notice tone="success" title="Password updated">Other sessions were signed out.</Notice>
        <div className="mt-5">
          <LinkButton to="/sign-in" variant="primary">Sign in</LinkButton>
        </div>
      </>
    )
  }

  if (outcome === 'invalid') {
    return (
      <>
        <title>Link expired · Evalune</title>
        <Notice tone="error" title="This link is invalid or has expired">
          Reset links work once and expire after 1 hour, and a newer email replaces older links.
        </Notice>
        <div className="mt-5">
          <LinkButton to="/forgot-password" variant="primary">Ask for a new link</LinkButton>
        </div>
      </>
    )
  }

  return (
    <>
      <title>Choose a new password · Evalune</title>
      <h1 className="text-[26px] font-semibold leading-8">Choose a new password</h1>
      <form ref={formRef} className="mt-6 space-y-4" onSubmit={onSubmit} noValidate>
        {network && (
          <Notice tone="warning" title="Can't reach Evalune" action={<Button size="sm" onClick={() => void save()}>Retry</Button>}>
            Check your connection. Your password was not changed yet.
          </Notice>
        )}
        <Field label="New password" error={errors.password}>
          <PasswordInput autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <PasswordChecklist password={password} tooCommon={isTooCommon(errors.password)} />
        </Field>
        <Field label="Confirm password" error={errors.confirm ?? (mismatch ? 'Passwords do not match.' : undefined)}>
          <PasswordInput autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" className="w-full" loading={saving}>
          Update password
        </Button>
      </form>
    </>
  )
}
