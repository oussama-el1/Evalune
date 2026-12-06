import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { Button, cx, Field, Icon, Input, Notice, PageHeader, Panel, type IconName } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { landingPath } from '@/features/auth/landing'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { chooseOrganization } from './current-organization'
import { checkOrganizationName, NAME_MAX_LENGTH } from './organization-name'
import { organizationsApi } from './organizations-api'

type Mode = 'create' | 'join'

const MODES: { value: Mode; title: string; body: string; icon: IconName }[] = [
  { value: 'create', title: 'Create organization', body: 'You become its Owner and can invite teachers.', icon: 'org' },
  { value: 'join', title: 'Join an organization', body: 'Use the invitation a colleague emailed you.', icon: 'userPlus' },
]

export function OnboardingPage() {
  const { state } = useSession()
  const [params] = useSearchParams()
  const [leaving, setLeaving] = useState(false)
  if (state.status !== 'signed-in') return null

  const { user, organizations } = state.session
  const creatingAnother = params.get('new') === '1'
  if (user.role !== 'teacher') return <Navigate to={landingPath(user)} replace />
  if (organizations.length > 0 && !leaving && !creatingAnother) return <Navigate to="/teacher" replace />

  return <Onboarding onCreated={() => setLeaving(true)} />
}

function Onboarding({ onCreated }: { onCreated: () => void }) {
  const [mode, setMode] = useState<Mode>('create')

  return (
    <div className="mx-auto max-w-[640px]">
      <title>Set up your workspace · Evalune</title>
      <PageHeader
        eyebrow="Getting started"
        title="Set up your workspace"
        description="Exams belong to an organization. Create one for your department, or join with an invitation from a colleague."
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {MODES.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={mode === option.value}
            onClick={() => setMode(option.value)}
            className={cx(
              'rounded-xl border p-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ever',
              mode === option.value ? 'border-ever bg-ever-50' : 'border-line bg-surface hover:border-line-strong',
            )}
          >
            <Icon name={option.icon} className="text-ever" />
            <span className="mt-3 block text-card font-semibold">{option.title}</span>
            <span className="block text-[14px] text-muted">{option.body}</span>
          </button>
        ))}
      </div>
      <Panel className="mt-6">{mode === 'create' ? <CreateForm onCreated={onCreated} /> : <JoinHelp />}</Panel>
    </div>
  )
}

function CreateForm({ onCreated }: { onCreated: () => void }) {
  const { refresh } = useSession()
  const navigate = useNavigate()
  const toast = useToast()
  const [name, setName] = useState('')
  const [error, setError] = useState<string[] | undefined>()
  const [unreachable, setUnreachable] = useState(false)
  const [saving, setSaving] = useState(false)

  async function create() {
    setSaving(true)
    setUnreachable(false)
    try {
      const organization = await organizationsApi.create({ name: name.trim() })
      onCreated()
      chooseOrganization(organization.id)
      await refresh()
      toast.show({ tone: 'success', title: 'Organization created', body: organization.name })
      navigate('/teacher/organization/members', { replace: true })
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.code === 'VALIDATION_FAILED' && e.fieldErrors.name) setError(e.fieldErrors.name)
      else if (e.code === 'NETWORK_ERROR') setUnreachable(true)
      else if (e.status !== 401) toast.show({ tone: 'error', title: "The organization wasn't created", body: e.message })
    } finally {
      setSaving(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const problem = checkOrganizationName(name)
    if (problem) return setError([problem])
    void create()
  }

  function onNameChange(value: string) {
    setName(value)
    if (error) setError(undefined)
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit} noValidate>
      {unreachable && (
        <Notice tone="warning" title="Can't reach Evalune" action={<Button size="sm" onClick={() => void create()}>Retry</Button>}>
          Check your connection. Nothing was created.
        </Notice>
      )}
      <Field label="Organization name" hint="Students see this on invitations." error={error}>
        <Input
          value={name}
          maxLength={NAME_MAX_LENGTH}
          placeholder="Northfield University — Life Sciences"
          onChange={(event) => onNameChange(event.target.value)}
        />
      </Field>
      <Button type="submit" variant="primary" loading={saving}>
        Create organization
      </Button>
    </form>
  )
}

function JoinHelp() {
  return (
    <div className="space-y-3 text-[14px]">
      <p className="flex items-start gap-2">
        <Icon name="inbox" className="mt-0.5 shrink-0 text-ever" />
        <span>
          Open the invitation link in the email from your colleague. It works for 7 days and adds you to their organization
          as a Member.
        </span>
      </p>
      <p className="text-muted">
        Can't find it? Check your spam folder, or ask the organization's Owner to send the invitation again. It must be sent
        to the email address you use here.
      </p>
    </div>
  )
}
