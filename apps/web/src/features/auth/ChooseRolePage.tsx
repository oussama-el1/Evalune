import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import type { CurrentUser } from '@evalune/contracts'
import { Button, cx, Field, Icon, Input, Notice, Spinner } from '@evalune/ui'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { authApi } from './auth-api'
import { landingPath, signedOutPath } from './landing'

type Role = 'teacher' | 'student'

const ROLES: { value: Role; title: string; body: string; icon: 'exams' | 'user' }[] = [
  { value: 'teacher', title: 'Teacher', body: 'Create and run exams', icon: 'exams' },
  { value: 'student', title: 'Student', body: 'Take exams I am invited to', icon: 'user' },
]

function afterChoice(user: CurrentUser, next: string | null): string {
  return user.role === 'teacher' ? '/teacher/onboarding' : landingPath(user, next)
}

export function ChooseRolePage() {
  const { state } = useSession()
  const [params] = useSearchParams()
  const next = params.get('next')
  const [leaving, setLeaving] = useState(false)

  if (state.status === 'loading') return <Spinner />
  if (state.status !== 'signed-in') {
    return <Navigate to={signedOutPath(state.status === 'signed-out' ? state.reason : 'never', '/welcome/role')} replace />
  }
  const { user } = state.session
  if (user.onboarded && !leaving) return <Navigate to={landingPath(user, next)} replace />
  return <RoleForm user={user} next={next} onSaved={() => setLeaving(true)} />
}

function RoleForm({ user, next, onSaved }: { user: CurrentUser; next: string | null; onSaved: () => void }) {
  const { refresh } = useSession()
  const navigate = useNavigate()
  const [name, setName] = useState(user.name)
  const [role, setRole] = useState<Role | null>(null)
  const [errors, setErrors] = useState<{ name?: string[]; role?: string[] }>({})
  const [network, setNetwork] = useState(false)
  const [saving, setSaving] = useState(false)

  async function save(chosen: Role) {
    setSaving(true)
    setNetwork(false)
    try {
      const saved = await authApi.chooseRole({ role: chosen, name: name.trim() })
      onSaved()
      await refresh() // the guards must see onboarded: true before the next page
      navigate(afterChoice(saved, next), { replace: true })
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.code === 'ALREADY_ONBOARDED') {
        await refresh()
      } else if (e.code === 'VALIDATION_FAILED') setErrors(e.fieldErrors)
      else setNetwork(true)
    } finally {
      setSaving(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const found: typeof errors = {}
    if (!name.trim()) found.name = ['Enter your full name.']
    else if (name.trim().length > 100) found.name = ['Use 100 characters at most.']
    if (!role) found.role = ['Choose teacher or student.']
    setErrors(found)
    if (role && Object.keys(found).length === 0) void save(role)
  }

  return (
    <>
      <title>Finish your profile · Evalune</title>
      <h1 className="text-section font-semibold">Finish your profile</h1>
      <p className="mt-1 text-[14px] text-muted">One step before you start.</p>
      <form className="mt-5 space-y-4" onSubmit={onSubmit} noValidate>
        {network && (
          <Notice tone="warning" title="Can't reach Evalune" action={<Button size="sm" onClick={() => role && void save(role)}>Retry</Button>}>
            Check your connection. Nothing was saved.
          </Notice>
        )}
        <Field label="Display name" error={errors.name}>
          <Input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <fieldset aria-describedby={errors.role ? 'role-error' : 'role-note'}>
          <legend className="mb-2 text-[14px] font-medium">I will use Evalune as</legend>
          <div className="grid grid-cols-2 gap-2">
            {ROLES.map((option) => (
              <label
                key={option.value}
                className={cx(
                  'cursor-pointer rounded-lg border p-3 text-left has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ever',
                  role === option.value ? 'border-ever bg-ever-50' : errors.role ? 'border-oxide' : 'border-line-strong',
                )}
              >
                <input
                  type="radio"
                  name="role"
                  value={option.value}
                  checked={role === option.value}
                  onChange={() => setRole(option.value)}
                  className="sr-only"
                />
                <Icon name={option.icon} className="text-ever" />
                <span className="mt-2 block text-[14px] font-semibold">{option.title}</span>
                <span className="block text-meta text-muted">{option.body}</span>
              </label>
            ))}
          </div>
          {errors.role ? (
            <p id="role-error" className="mt-2 flex items-center gap-1.5 text-meta text-oxide">
              <Icon name="alert" size={14} />
              {errors.role[0]}
            </p>
          ) : (
            <p id="role-note" className="mt-2 text-meta text-muted">
              You choose once. To change it later, ask an administrator.
            </p>
          )}
        </fieldset>
        <Button type="submit" variant="primary" className="w-full" loading={saving}>
          Continue
        </Button>
      </form>
    </>
  )
}
