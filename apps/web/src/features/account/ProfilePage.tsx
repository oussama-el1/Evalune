import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { CurrentUser, PlatformRole } from '@evalune/contracts'
import { Button, Chip, Field, Icon, Input, PageHeader, Panel } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { useToast } from '@/components/toast/ToastProvider'
import { FortyTwoMark, GoogleMark } from '@/features/auth/OAuthButtons'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { accountApi } from './account-api'
import { AvatarUploader } from './AvatarUploader'

const ROLE_LABEL: Record<PlatformRole, string> = { admin: 'Admin', teacher: 'Teacher', student: 'Student' }

const NAME_MAX = 100
function checkName(name: string): string | undefined {
  const trimmed = name.trim()
  if (!trimmed) return 'Enter your full name.'
  if (trimmed.length > NAME_MAX) return `Use ${NAME_MAX} characters at most.`
  return undefined
}

/**
 * /profile for every role
 */
export function ProfilePage() {
  const { state, updateUser } = useSession()
  if (state.status !== 'signed-in') return null
  return <Profile user={state.session.user} onSaved={updateUser} />
}

function Profile({ user, onSaved }: { user: CurrentUser; onSaved: (user: CurrentUser) => void }) {
  const toast = useToast()
  const formId = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const [name, setName] = useState(user.name)
  const [error, setError] = useState<string[] | undefined>()
  const [saving, setSaving] = useState(false)
  const [focusRequest, setFocusRequest] = useState(0)

  const dirty = name.trim() !== user.name

  useEffect(() => {
    if (focusRequest > 0) formRef.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()
  }, [focusRequest])

  function showError(messages: string[]) {
    setError(messages)
    setFocusRequest((n) => n + 1)
  }

  async function save() {
    setSaving(true)
    try {
      const saved = await accountApi.updateProfile({ name: name.trim() })
      onSaved(saved)
      setName(saved.name)
      setError(undefined)
      toast.show({ tone: 'success', title: 'Profile updated', body: 'Your new name now shows everywhere in Evalune.' })
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.code === 'VALIDATION_FAILED' && e.fieldErrors.name) showError(e.fieldErrors.name)
      else if (e.status !== 401) {
        toast.show({ tone: 'error', title: "Your changes weren't saved", body: e.message })
      }
    } finally {
      setSaving(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!dirty || saving) return
    const problem = checkName(name)
    if (problem) return showError([problem])
    void save()
  }

  function onNameChange(value: string) {
    setName(value)
    if (error) {
      const problem = checkName(value)
      setError(problem ? [problem] : undefined)
    }
  }

  return (
    <>
      <title>Profile · Evalune</title>
      <PageHeader
        title="Profile"
        description="How you appear to teachers, students, and colleagues."
        actions={
          <Button type="submit" form={formId} variant="primary" disabled={!dirty} loading={saving}>
            {dirty ? 'Save changes' : 'Saved'}
          </Button>
        }
      />
      <div className="grid max-w-[1120px] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <Panel title="Personal details">
            <form id={formId} ref={formRef} onSubmit={onSubmit} noValidate className="grid gap-5 sm:grid-cols-2">
              <Field label="Full name" error={error}>
                <Input autoComplete="name" value={name} onChange={(e) => onNameChange(e.target.value)} />
              </Field>
              <Field label="Email" hint="The address you sign in with. It can't be changed.">
                <Input type="email" value={user.email} readOnly />
              </Field>
              <Field label="Role" hint="Only a platform admin can change roles.">
                <Input value={ROLE_LABEL[user.role]} readOnly />
              </Field>
            </form>
          </Panel>
          <SignInMethods email={user.email} />
        </div>
        <AvatarUploader user={user} onSaved={onSaved} />
      </div>
    </>
  )
}

function SignInMethods({ email }: { email: string }) {
  return (
    <Panel title="Sign-in methods">
      <ul className="divide-y divide-line">
        <Method mark={<Icon name="key" />} title="Email and password" detail={email}>
          <LinkButton to="/forgot-password" state={{ email }} size="sm">Change password</LinkButton>
        </Method>
        <Method mark={<GoogleMark />} title="Google" detail="Linking a Google account comes later.">
          <Chip>Not available yet</Chip>
        </Method>
        <Method mark={<FortyTwoMark />} title="42" detail="Linking a 42 account comes later.">
          <Chip>Not available yet</Chip>
        </Method>
      </ul>
      <p className="mt-4 flex gap-2 text-meta text-muted">
        <Icon name="info" size={16} className="mt-px shrink-0" />
        We email you a link to choose a new password. Setting it signs you out on every device, this one too.
      </p>
    </Panel>
  )
}

function Method({ mark, title, detail, children }: { mark: ReactNode; title: string; detail: string; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line text-ink">
        {mark}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium text-ink">{title}</p>
        <p className="text-meta text-muted [overflow-wrap:anywhere]">{detail}</p>
      </div>
      {children}
    </li>
  )
}
