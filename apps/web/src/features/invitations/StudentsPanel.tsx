import { useMemo, useState } from 'react'
import type { ExamInvitation } from '@evalune/contracts'
import { Avatar, Button, Checkbox, Chip, Icon, IconButton, Input, Panel } from '@evalune/ui'
import { formatShortMoment } from '@/components/exam/exam-dates'
import {
  canInviteAgain,
  canResend,
  canRevoke,
  isWaiting,
  matchesSearch,
  ROW_STATES,
  rowLook,
  rowState,
  type RowState,
} from './invitation-rows'

export interface RowActions {
  onApprove: (row: ExamInvitation) => void
  onDeny: (row: ExamInvitation) => void
  onResend: (rows: ExamInvitation[]) => void
  onRevoke: (rows: ExamInvitation[]) => void
  onInviteAgain: (row: ExamInvitation) => void
}

type Filter = 'all' | RowState

export function StudentsPanel({ rows, isDraft, actions }: {
  rows: ExamInvitation[]
  isDraft: boolean
  actions: RowActions | null
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const shown = useMemo(
    () => rows.filter((row) => (filter === 'all' || rowState(row) === filter) && matchesSearch(row, query)),
    [rows, filter, query],
  )
  const selected = rows.filter((row) => selectedIds.includes(row.id))

  function toggle(row: ExamInvitation, on: boolean) {
    setSelectedIds((ids) => (on ? [...ids, row.id] : ids.filter((id) => id !== row.id)))
  }

  function bulk(run: (rows: ExamInvitation[]) => void, eligible: ExamInvitation[]) {
    run(eligible)
    setSelectedIds([])
  }

  return (
    <Panel
      className="mt-6"
      padded={false}
      title={`Students · ${rows.length}`}
      actions={<Filters query={query} onQuery={setQuery} filter={filter} onFilter={setFilter} />}
    >
      {actions && selected.length > 0 && (
        <SelectionBar
          selected={selected}
          isDraft={isDraft}
          onResend={(eligible) => bulk(actions.onResend, eligible)}
          onRevoke={(eligible) => bulk(actions.onRevoke, eligible)}
        />
      )}
      {rows.length === 0 ? (
        <Empty />
      ) : (
        <Table
          rows={shown}
          isDraft={isDraft}
          actions={actions}
          selectedIds={selectedIds}
          onToggle={toggle}
          onToggleAll={(on) => setSelectedIds(on ? shown.map((row) => row.id) : [])}
        />
      )}
    </Panel>
  )
}

function Filters({ query, onQuery, filter, onFilter }: {
  query: string
  onQuery: (query: string) => void
  filter: Filter
  onFilter: (filter: Filter) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <Input aria-label="Search students" type="search" placeholder="Search students" value={query} onChange={(event) => onQuery(event.target.value)} className="w-full sm:w-56" />
      <select
        aria-label="Filter by status"
        value={filter}
        onChange={(event) => onFilter(event.target.value as Filter)}
        className="h-10 rounded-lg border border-line-strong bg-surface px-3 text-[14px]"
      >
        <option value="all">All statuses</option>
        {ROW_STATES.map((look) => <option key={look.state} value={look.state}>{look.label}</option>)}
      </select>
    </div>
  )
}

function SelectionBar({ selected, isDraft, onResend, onRevoke }: {
  selected: ExamInvitation[]
  isDraft: boolean
  onResend: (rows: ExamInvitation[]) => void
  onRevoke: (rows: ExamInvitation[]) => void
}) {
  const resendable = isDraft ? [] : selected.filter(canResend)
  const revocable = selected.filter(canRevoke)
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line bg-ever-50 px-5 py-2 text-[14px]">
      <span className="font-medium">{selected.length} selected</span>
      <Button size="sm" disabled={resendable.length === 0} onClick={() => onResend(resendable)}>
        Resend{resendable.length > 0 && resendable.length < selected.length ? ` (${resendable.length})` : ''}
      </Button>
      <Button size="sm" variant="danger" disabled={revocable.length === 0} onClick={() => onRevoke(revocable)}>
        Revoke{revocable.length > 0 && revocable.length < selected.length ? ` (${revocable.length})` : ''}
      </Button>
    </div>
  )
}

function Empty() {
  return (
    <div className="p-10 text-center">
      <p className="font-medium">No students invited yet</p>
      <p className="text-[14px] text-muted">Paste emails above or share the open link.</p>
    </div>
  )
}

function Table({ rows, isDraft, actions, selectedIds, onToggle, onToggleAll }: {
  rows: ExamInvitation[]
  isDraft: boolean
  actions: RowActions | null
  selectedIds: string[]
  onToggle: (row: ExamInvitation, on: boolean) => void
  onToggleAll: (on: boolean) => void
}) {
  const allSelected = rows.length > 0 && rows.every((row) => selectedIds.includes(row.id))
  const cell = 'px-3 py-3 sm:px-5'
  return (
    <div className="relative max-h-[640px] overflow-auto">
      <table className="w-full text-left text-[14px]">
        <caption className="sr-only">Students invited to this exam, and requests to join</caption>
        <thead className="sticky top-0 z-10 border-b border-line bg-surface text-meta uppercase tracking-wide text-muted shadow-[0_1px_0_var(--line)]">
          <tr>
            {actions && (
              <th scope="col" className={cell}>
                <Checkbox checked={allSelected} onChange={onToggleAll} label={<span className="sr-only">Select all shown</span>} />
              </th>
            )}
            <th scope="col" className={`${cell} font-medium`}>Student</th>
            <th scope="col" className={`${cell} font-medium`}>Status</th>
            <th scope="col" className={`${cell} hidden font-medium md:table-cell`}>Via</th>
            <th scope="col" className={`${cell} hidden font-medium md:table-cell`}>Sent</th>
            {actions && <th scope="col" className={cell}><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td colSpan={6} className="p-8 text-center text-muted">No student matches this search.</td></tr>
          )}
          {rows.map((row) => (
            <tr key={row.id} className="border-t border-line hover:bg-surface-2">
              {actions && (
                <td className={cell}>
                  <Checkbox checked={selectedIds.includes(row.id)} onChange={(on) => onToggle(row, on)} label={<span className="sr-only">Select {row.email}</span>} />
                </td>
              )}
              <td className={`${cell} max-w-[300px]`}><StudentCell row={row} /></td>
              <td className={`${cell} whitespace-nowrap`}><StatusChip row={row} /></td>
              <td className={`${cell} hidden text-muted md:table-cell`}>{row.source === 'link' ? 'Link' : 'Email'}</td>
              <td className={`${cell} hidden whitespace-nowrap font-mono text-[12px] text-muted md:table-cell`}>{sentText(row, isDraft)}</td>
              {actions && (
                <td className={`${cell} whitespace-nowrap text-right`}><RowButtons row={row} isDraft={isDraft} actions={actions} /></td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function StudentCell({ row }: { row: ExamInvitation }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {row.user ? <Avatar name={row.user.name} src={row.user.avatarUrl} size={36} /> : <NoAccountYet />}
      {row.user ? <NameAndEmail name={row.user.name} email={row.email} /> : <EmailOnly email={row.email} />}
    </div>
  )
}

function NameAndEmail({ name, email }: { name: string; email: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate font-medium">{name}</p>
      <p className="truncate font-mono text-[12px] text-muted">{email}</p>
    </div>
  )
}

function EmailOnly({ email }: { email: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate font-medium">{email}</p>
      <p className="truncate text-[12px] text-muted">Name shown once they join</p>
    </div>
  )
}

function NoAccountYet() {
  return (
    <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-canvas text-muted">
      <Icon name="invite" size={16} />
    </span>
  )
}

function StatusChip({ row }: { row: ExamInvitation }) {
  const look = rowLook(row)
  return <Chip tone={look.tone} icon={look.icon}>{look.label}</Chip>
}

function sentText(row: ExamInvitation, isDraft: boolean): string {
  if (row.source === 'link') return '—'
  if (!row.lastSentAt) return isDraft ? 'At publish' : 'Not sent'
  const times = row.sendCount > 1 ? ` · ${row.sendCount}×` : ''
  return `${formatShortMoment(row.lastSentAt)}${times}`
}

function RowButtons({ row, isDraft, actions }: { row: ExamInvitation; isDraft: boolean; actions: RowActions }) {
  if (isWaiting(row)) {
    return (
      <span className="inline-flex gap-1.5">
        <Button size="sm" variant="success" onClick={() => actions.onApprove(row)}>Approve</Button>
        <Button size="sm" onClick={() => actions.onDeny(row)}>Deny</Button>
      </span>
    )
  }
  if (canInviteAgain(row)) {
    return <Button size="sm" variant="tertiary" onClick={() => actions.onInviteAgain(row)}>Invite again</Button>
  }

  const resend = !isDraft && canResend(row)
  const revoke = canRevoke(row)
  if (!resend && !revoke) return null
  return (
    <span className="inline-flex gap-1">
      {resend && <RowButton icon="send" label={`Resend invitation to ${row.email}`} onClick={() => actions.onResend([row])} />}
      {revoke && <RowButton icon="x" danger label={`Revoke ${row.email}`} onClick={() => actions.onRevoke([row])} />}
    </span>
  )
}

function RowButton({ icon, label, danger = false, onClick }: {
  icon: 'send' | 'x'
  label: string
  danger?: boolean
  onClick: () => void
}) {
  return (
    <IconButton size="sm" icon={icon} tone={danger ? 'danger' : 'default'} label={label} onClick={onClick} />
  )
}
