import { useState } from 'react'
import { InvitationPolicy, type ExamJoinLink, type UpdateExamJoinLinkRequest } from '@evalune/contracts'
import { Button, Field, IconButton, Input, Panel, Switch } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'

interface Form {
  enabled: boolean
  requiresApproval: boolean
  limit: string
}

const formOf = (link: ExamJoinLink): Form => ({
  enabled: link.enabled,
  requiresApproval: link.requiresApproval,
  limit: link.capacity === null ? '' : String(link.capacity),
})

export function OpenLinkPanel({ link, locked, onSave }: {
  link: ExamJoinLink
  locked: boolean
  onSave: (settings: UpdateExamJoinLinkRequest) => Promise<void>
}) {
  const [form, setForm] = useState<Form>(() => formOf(link))
  const [saving, setSaving] = useState(false)
  const limitError = limitProblem(form.limit)
  const changed = JSON.stringify(form) !== JSON.stringify(formOf(link))

  async function save() {
    setSaving(true)
    await onSave({ enabled: form.enabled, requiresApproval: form.requiresApproval, capacity: capacityOf(form.limit) })
    setSaving(false)
  }

  return (
    <Panel title="Open link">
      <Switch
        checked={form.enabled}
        disabled={locked}
        onChange={(enabled) => setForm({ ...form, enabled })}
        label="Anyone with the link can join"
        desc="Invited students can always join from their email."
      />
      <div className="mt-4 space-y-4">
        <LinkBox url={link.url} />
        <Switch
          checked={form.requiresApproval}
          disabled={locked || !form.enabled}
          onChange={(requiresApproval) => setForm({ ...form, requiresApproval })}
          label="Require my approval"
          desc="Students who join by link wait as Pending approval."
        />
        <Field label="Limit of students who join by link" optional hint={joinedText(link.joinedCount)} error={limitError ?? undefined}>
          <Input
            inputMode="numeric"
            value={form.limit}
            disabled={locked || !form.enabled}
            placeholder="No limit"
            onChange={(event) => setForm({ ...form, limit: event.target.value })}
          />
        </Field>
        {!locked && (
          <Button variant="primary" size="sm" loading={saving} disabled={!changed || limitError !== null} onClick={() => void save()}>
            Save link settings
          </Button>
        )}
      </div>
    </Panel>
  )
}

function LinkBox({ url }: { url: string | null }) {
  const toast = useToast()
  if (!url) return <p className="text-meta text-muted">The link appears when you publish the exam.</p>

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast.show({ tone: 'success', title: 'Link copied' })
    } catch {
      toast.show({ tone: 'error', title: "The link wasn't copied", body: text })
    }
  }

  return (
    <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 p-1.5 pl-3">
      <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{url}</span>
      <IconButton icon="copy" label="Copy link" onClick={() => void copy(url)} />
    </div>
  )
}

function joinedText(count: number): string {
  return count === 1 ? '1 student joined by link.' : `${count} students joined by link.`
}

function capacityOf(limit: string): number | null {
  return limit.trim() === '' ? null : Number(limit.trim())
}

function limitProblem(limit: string): string | null {
  const text = limit.trim()
  if (text === '') return null
  const value = Number(text)
  if (!/^\d+$/.test(text) || value < 1 || value > InvitationPolicy.maxCapacity) {
    return `Enter a whole number from 1 to ${InvitationPolicy.maxCapacity}, or leave it empty.`
  }
  return null
}
