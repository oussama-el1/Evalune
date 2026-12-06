import { useId, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import type { UserOrganization } from '@evalune/contracts'
import { Button, EmptyState, Field, Input, PageHeader, Panel } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { useToast } from '@/components/toast/ToastProvider'
import { landingPath } from '@/features/auth/landing'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { useCurrentOrganization } from './current-organization'
import { DeleteOrganizationDialog } from './DeleteOrganizationDialog'
import { checkOrganizationName, NAME_MAX_LENGTH } from './organization-name'
import { organizationsApi } from './organizations-api'

const MEMBERS_PAGE = '/teacher/organization/members'

/** /teacher/organization. */
export function SettingsPage() {
  const { state } = useSession()
  const organization = useCurrentOrganization()
  if (state.status !== 'signed-in') return null

  const { user } = state.session
  if (user.role !== 'teacher') return <Navigate to={landingPath(user)} replace />

  if (!organization) return <Navigate to="/teacher/onboarding" replace />

  if (organization.role !== 'owner') return <OwnerOnly organization={organization} />
  return <Settings key={organization.id} organization={organization} />
}

function OwnerOnly({ organization }: { organization: UserOrganization }) {
  return (
    <>
      <title>Organization settings · Evalune</title>
      <PageHeader eyebrow={organization.name} title="Organization settings" />
      <Panel>
        <EmptyState
          art="lock"
          title="Only the Owner can change organization settings"
          body="You are a Member. Ask the Owner of the organization to rename or delete it."
          action={<LinkButton to={MEMBERS_PAGE}>See the members</LinkButton>}
        />
      </Panel>
    </>
  )
}

function Settings({ organization }: { organization: UserOrganization }) {
  const { refresh } = useSession()
  const navigate = useNavigate()
  const toast = useToast()
  const formId = useId()
  const [name, setName] = useState(organization.name)
  const [error, setError] = useState<string[] | undefined>()
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const dirty = name.trim() !== organization.name

  async function save() {
    setSaving(true)
    try {
      const saved = await organizationsApi.rename(organization.id, name.trim())
      await refresh()
      setName(saved.name)
      toast.show({ tone: 'success', title: 'Organization updated', body: saved.name })
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.code === 'VALIDATION_FAILED' && e.fieldErrors.name) setError(e.fieldErrors.name)
      else if (e.status !== 401) toast.show({ tone: 'error', title: "Your changes weren't saved", body: e.message })
    } finally {
      setSaving(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!dirty || saving) return
    const problem = checkOrganizationName(name)
    if (problem) return setError([problem])
    void save()
  }

  async function onDeleted() {
    toast.show({ tone: 'success', title: 'Organization deleted', body: organization.name })
    await refresh()
    navigate('/teacher/onboarding', { replace: true })
  }

  return (
    <>
      <title>Organization settings · Evalune</title>
      <PageHeader
        eyebrow={organization.name}
        title="Organization settings"
        actions={
          <Button type="submit" form={formId} variant="primary" loading={saving} disabled={!dirty}>
            {dirty ? 'Save changes' : 'Saved'}
          </Button>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Panel title="Details">
            <form id={formId} onSubmit={onSubmit} noValidate>
              <Field label="Name" hint="Teachers and students see this name on invitations." error={error}>
                <Input
                  value={name}
                  maxLength={NAME_MAX_LENGTH}
                  onChange={(event) => {
                    setName(event.target.value)
                    if (error) setError(undefined)
                  }}
                />
              </Field>
            </form>
          </Panel>
          <Panel title="Owner">
            <p className="text-[14px] text-ink-2">
              You are the Owner. To hand this role to another teacher, open Members and choose <strong>Make Owner</strong>.
            </p>
            <LinkButton to={MEMBERS_PAGE} className="mt-4">Open Members</LinkButton>
          </Panel>
        </div>
        <Panel title="Danger zone" className="self-start border-oxide/30">
          <p className="text-[14px] text-muted">
            Deleting the organization removes every teacher from it. Exams and results are kept, so students keep their grades.
          </p>
          <Button variant="danger" icon="trash" className="mt-4" onClick={() => setDeleting(true)}>
            Delete organization
          </Button>
        </Panel>
      </div>
      <DeleteOrganizationDialog
        organizationId={organization.id}
        organizationName={organization.name}
        open={deleting}
        onClose={() => setDeleting(false)}
        onDeleted={onDeleted}
      />
    </>
  )
}
