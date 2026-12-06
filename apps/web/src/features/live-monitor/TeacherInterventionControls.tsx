import { useLayoutEffect, useRef, useState } from 'react'
import { Button, Dialog, IconButton, Menu, Notice, type IconName } from '@evalune/ui'
import {
  MAX_TEACHER_EXTENSION_SECONDS, MAX_TEACHER_MESSAGE_LENGTH, MAX_TEACHER_REASON_LENGTH,
  type LiveMonitorAttempt, type LiveSessionResponse, type TeacherAttemptAction, type TeacherAttemptCommand,
} from '@evalune/contracts'
import { ApiError, api, getAuthenticationGeneration } from '@/lib/api'

const labels: Record<TeacherAttemptAction, string> = {
  message: 'Message', 'add-time': 'Add time', lock: 'Lock', unlock: 'Unlock', 'force-submit': 'Force-submit', admit: 'Let in',
}

export type InterventionSelection = {
  action: TeacherAttemptAction
  student?: { attemptId: string; studentName: string }
}

export function availableInterventions(row: LiveMonitorAttempt, session: LiveSessionResponse, onSite: boolean): TeacherAttemptAction[] {
  if (row.status === 'invited' || row.status === 'ready') {
    const now = Date.parse(session.serverTime)
    const lobby = (session.status === 'published' || session.status === 'open') &&
      now >= Date.parse(session.windowStartsAt ?? '') - 15 * 60_000 && now < Date.parse(session.windowEndsAt ?? '')
    if (!lobby) return []
    return onSite && row.status === 'invited' && !row.admitted && now >= Date.parse(session.windowStartsAt ?? '')
      ? ['message', 'admit'] : ['message']
  }
  if (session.status !== 'open' || !['in_progress', 'disconnected', 'locked'].includes(row.status)) return []
  if (Date.parse(row.endsAt ?? '') <= Date.parse(session.serverTime)) return ['force-submit']
  return ['message', 'add-time', row.status === 'locked' ? 'unlock' : 'lock', 'force-submit']
}

const icons: Record<TeacherAttemptAction, IconName> = {
  message: 'message', 'add-time': 'clock', lock: 'lock', unlock: 'unlock', 'force-submit': 'send', admit: 'check',
}

export function TeacherInterventionActions({ row, session, onSite, disabled, select }: {
  row: LiveMonitorAttempt
  session: LiveSessionResponse
  onSite: boolean
  disabled: boolean
  select: (value: InterventionSelection) => void
}) {
  const actions = availableInterventions(row, session, onSite)
  if (!actions.length) return null
  const student = { attemptId: row.attemptId, studentName: row.studentName }
  const primary = actions.find(action => action === 'unlock' || action === 'admit')
  const others = actions.filter(action => action !== primary)
  const label = `Actions for ${row.studentName}`
  return <div className="inline-flex items-center gap-1">
    {primary && <Button size="sm" variant="primary" icon={icons[primary]} disabled={disabled}
      onClick={() => select({ action: primary, student })}>{labels[primary]}</Button>}
    {others.length > 0 && <Menu label={label} items={others.map(action => ({
      label: labels[action],
      icon: icons[action],
      danger: action === 'force-submit' || action === 'lock',
      disabled,
      onSelect: () => select({ action, student }),
    }))} trigger={props => <IconButton {...props} icon="more" label={label} />} />}
  </div>
}

export function TeacherInterventionDialog({ selection, examId, disabled, close, refresh, onSuccess }: {
  selection: InterventionSelection
  examId: string
  disabled: boolean
  close: () => void
  refresh: () => void
  onSuccess: (message: string) => void
}) {
  const { action, student } = selection
  const [text, setText] = useState('')
  const [seconds, setSeconds] = useState('300')
  const [pending, setPending] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)
  const command = useRef<{ key: string; body: Omit<TeacherAttemptCommand, 'action'> } | null>(null)
  useLayoutEffect(() => () => active.current?.abort(), [])
  const reason = action === 'lock' || action === 'unlock' || action === 'admit'
  const textInput = reason || action === 'message'
  const valid = textInput ? Boolean(text.trim()) : action !== 'add-time' ||
    (/^\d+$/.test(seconds) && Number(seconds) >= 1 && Number(seconds) <= MAX_TEACHER_EXTENSION_SECONDS)

  async function send() {
    if (active.current || disabled || !valid) return
    const auth = getAuthenticationGeneration()
    if (auth.ended) return
    const controller = new AbortController()
    active.current = controller
    const current = () => !controller.signal.aborted && auth === getAuthenticationGeneration()
    const body = action === 'message' ? { message: text.trim() } : reason ? { reason: text.trim() }
      : action === 'add-time' ? { seconds: Number(seconds) } : { confirm: true }
    const request = command.current ?? { key: crypto.randomUUID(), body }
    command.current = request
    setPending(true)
    setError('')
    const endpoint = student ? `/attempts/${encodeURIComponent(student.attemptId)}/actions/${action}`
      : `/exams/${encodeURIComponent(examId)}/live-session/actions/message`
    try {
      const receipt = await api<{ affected: number }>(endpoint, {
        method: 'POST', headers: { 'Idempotency-Key': request.key }, body: request.body,
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
      })
      if (current()) {
        refresh()
        onSuccess(student ? 'Teacher action applied.' : `Message sent to ${receipt.affected} participants.`)
      }
    } catch (failure) {
      if (!current()) return
      refresh()
      const ambiguous = !(failure instanceof ApiError) || failure.status === 0 || failure.status >= 500
      const mustReconcile = ambiguous
      setUncertain(mustReconcile)
      setError(mustReconcile ? 'The result could not be confirmed. Retry this same request to check it safely.'
        : failure instanceof Error ? failure.message : 'The action failed.')
      if (!mustReconcile) command.current = null
    } finally {
      if (active.current === controller) active.current = null
      if (current()) setPending(false)
    }
  }

  return <Dialog open title={student ? `${labels[action]} · ${student.studentName}` : 'Message all participants'}
    onClose={() => { if (!pending && !uncertain) close() }}
    footer={<>
      <Button disabled={pending || uncertain} onClick={close}>Cancel</Button>
      <Button variant={action === 'force-submit' || action === 'lock' ? 'danger' : 'primary'} loading={pending}
        disabled={pending || disabled || !valid} onClick={() => void send()}>
        {uncertain ? 'Retry same request' : action === 'message' ? 'Send message' : labels[action]}
      </Button>
    </>}>
    <div className="space-y-3">
      {action === 'force-submit' && <p>The server will submit this student’s saved answers and end their attempt. This cannot be undone.</p>}
      {action === 'admit' && <p>This waives the on-site Location check during the scheduled entry window. Other entry requirements still apply.</p>}
      {action === 'add-time' && <label className="grid gap-1">
        Extra seconds
        <input type="number" min={1} max={MAX_TEACHER_EXTENSION_SECONDS} value={seconds} disabled={pending || uncertain}
          className="rounded-md border border-line p-2" onChange={event => setSeconds(event.target.value)} />
      </label>}
      {textInput && <label className="grid gap-1">
        {reason ? 'Reason' : 'Message'}
        <textarea rows={3} value={text} disabled={pending || uncertain} className="rounded-md border border-line p-2"
          maxLength={reason ? MAX_TEACHER_REASON_LENGTH : MAX_TEACHER_MESSAGE_LENGTH} onChange={event => setText(event.target.value)} />
      </label>}
      {error && <Notice title="Teacher action" tone="error">{error}</Notice>}
    </div>
  </Dialog>
}
