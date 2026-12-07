import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useParams } from 'react-router'
import type { ExamInvitation, ExamInvitationList, ExamJoinLink, UpdateExamJoinLinkRequest } from '@evalune/contracts'
import { Button, ConfirmDialog, Notice, Spinner } from '@evalune/ui'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { useToast } from '@/components/toast/ToastProvider'
import { landingPath } from '@/features/auth/landing'
import { ContactPickerDialog } from '@/features/contacts/ContactPickerDialog'
import { useNotifications } from '@/features/notifications/NotificationsProvider'
import { NotFoundPage } from '@/features/public/SystemPages'
import { StatusPage } from '@/features/public/StatusPage'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { useFitToWindow } from '@/lib/useFitToWindow'
import { MAX_PER_SEND } from './email-paste'
import { examAcceptsChanges } from './invitation-rows'
import { invitationsApi } from './invitations-api'
import { InviteByEmailPanel } from './InviteByEmailPanel'
import { OpenLinkPanel } from './OpenLinkPanel'
import { StudentsPanel, type RowActions } from './StudentsPanel'

interface Data {
  list: ExamInvitationList
  link: ExamJoinLink
}

type Load = { status: 'loading' } | { status: 'ready'; data: Data } | { status: 'not-found' } | { status: 'failed' }

const REFRESH_EVERY_MS = 15_000

type Outcome<T = unknown> = { ok: true; value: T } | { ok: false; error: ApiError }

/** /teacher/exams/:examId/invitations */
export function ExamInvitationsPage() {
  const { state } = useSession()
  const { examId = '' } = useParams()
  if (state.status !== 'signed-in') return null

  const { user } = state.session
  if (user.role !== 'teacher') return <Navigate to={landingPath(user)} replace />

  return <Invitations key={examId} examId={examId} />
}

function Invitations({ examId }: { examId: string }) {
  const toast = useToast()
  const { subscribe } = useNotifications()
  const [load, setLoad] = useState<Load>({ status: 'loading' })
  const [suspended, setSuspended] = useState(false)
  const [revoking, setRevoking] = useState<ExamInvitation[] | null>(null)
  const [picking, setPicking] = useState(false)

  const latestRequest = useRef(0)

  const fetchData = useCallback(async (): Promise<Data | null> => {
    const request = ++latestRequest.current
    const [list, link] = await Promise.all([invitationsApi.list(examId), invitationsApi.joinLink(examId)])
    return request === latestRequest.current ? { list, link } : null
  }, [examId])

  const reload = useCallback(async () => {
    try {
      const data = await fetchData()
      if (data) setLoad({ status: 'ready', data })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.status === 401) return
      setLoad({ status: error.status === 404 ? 'not-found' : 'failed' })
    }
  }, [fetchData])

  const refreshQuietly = useCallback(async () => {
    if (document.visibilityState !== 'visible') return
    try {
      const data = await fetchData()
      if (data) setLoad((current) => (current.status === 'ready' ? { status: 'ready', data } : current))
    } catch {
    }
  }, [fetchData])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    const timer = window.setInterval(() => void refreshQuietly(), REFRESH_EVERY_MS)
    const onVisible = () => void refreshQuietly()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [refreshQuietly])

  useEffect(
    () =>
      subscribe((event) => {
        if (event.type === 'new' && event.item.type === 'exam.join_requested') void reload()
      }),
    [subscribe, reload],
  )

  async function attempt<T>(change: () => Promise<T>): Promise<Outcome<T>> {
    try {
      return { ok: true, value: await change() }
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.code === 'ORGANIZATION_SUSPENDED') setSuspended(true)
      return { ok: false, error }
    }
  }

  function showFailure(title: string, outcome: Outcome) {
    if (outcome.ok || outcome.error.status === 401) return
    toast.show({ tone: 'error', title, body: outcome.error.message })
  }

  async function runOne(change: () => Promise<unknown>, success: string, failure: string, body?: string) {
    const outcome = await attempt(change)
    if (outcome.ok) toast.show({ tone: 'success', title: success, body })
    showFailure(failure, outcome)
    await reload()
  }

  async function runMany(rows: ExamInvitation[], change: (row: ExamInvitation) => Promise<unknown>, done: string, failure: string) {
    const outcomes: Outcome[] = []
    for (const row of rows) outcomes.push(await attempt(() => change(row)))
    const failed = outcomes.filter((outcome) => !outcome.ok)
    if (failed.length < rows.length) toast.show({ tone: 'success', title: `${done} ${countText(rows.length - failed.length)}` })
    if (failed[0]) showFailure(`${failure} ${countText(failed.length)}`, failed[0])
    await reload()
  }

  if (load.status === 'loading') return <Loading />
  if (load.status === 'not-found') return <NotFoundPage />
  if (load.status === 'failed') return <Failed onRetry={() => void reload()} />

  const { list, link } = load.data
  const isDraft = list.exam.status === 'draft'
  const locked = suspended || !examAcceptsChanges(list.exam, new Date())

  async function send(emails: string[]): Promise<boolean> {
    const outcome = await attempt(() => invitationsApi.invite(examId, emails))
    if (outcome.ok) toast.show({ tone: 'success', ...inviteSummary(outcome.value, isDraft) })
    showFailure("The invitations weren't sent", outcome)
    await reload()
    return outcome.ok
  }

  async function sendToContacts(userIds: string[]): Promise<boolean> {
    const outcome = await attempt(() => invitationsApi.inviteContacts(examId, userIds))
    if (outcome.ok) toast.show({ tone: 'success', ...inviteSummary(outcome.value, isDraft) })
    showFailure("The invitations weren't sent", outcome)
    await reload()
    return outcome.ok
  }

  async function saveLink(settings: UpdateExamJoinLinkRequest) {
    await runOne(() => invitationsApi.saveJoinLink(examId, settings), 'Link settings saved', "The link settings weren't saved")
  }

  const actions: RowActions = {
    onApprove: (row) => void runOne(() => invitationsApi.approve(examId, row.id), 'Request approved', "The request wasn't approved", nameOf(row)),
    onDeny: (row) => void runOne(() => invitationsApi.deny(examId, row.id), 'Request declined', "The request wasn't declined", nameOf(row)),
    onInviteAgain: (row) => void send([row.email]),
    onResend: (rows) => void runMany(rows, (row) => invitationsApi.resend(examId, row.id), 'Invitation resent to', "Couldn't resend to"),
    onRevoke: (rows) => setRevoking(rows),
  }

  return (
    <div>
      <title>{`Invitations · ${list.exam.title} · Evalune`}</title>
      <ExamHeader exam={list.exam} active="invitations" />
      <StateNotice isDraft={isDraft} suspended={suspended} locked={locked} />
      <InvitationsLayout
        tools={<>
          {!locked && <InviteByEmailPanel rows={list.items} onSend={send} onFromContacts={() => setPicking(true)} />}
          <OpenLinkPanel key={JSON.stringify(link)} link={link} locked={locked} onSave={saveLink} />
        </>}
        students={<StudentsPanel rows={list.items} isDraft={isDraft} actions={locked ? null : actions} />}
      />
      <ContactPickerDialog
        open={picking && !locked}
        onClose={() => setPicking(false)}
        role="student"
        title="Invite from contacts"
        description="Your contacts who are students. They get the same invitation as a pasted address."
        max={MAX_PER_SEND}
        onInvite={sendToContacts}
      />
      <ConfirmDialog
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        danger
        title={revoking?.length === 1 ? 'Revoke invitation?' : `Revoke ${revoking?.length ?? 0} invitations?`}
        body="They can no longer open or start this exam. A student who already started can't be revoked."
        confirmLabel="Revoke"
        onConfirm={async () => {
          const rows = revoking ?? []
          setRevoking(null)
          await runMany(rows, (row) => invitationsApi.revoke(examId, row.id), 'Revoked', "Couldn't revoke")
        }}
      />
    </div>
  )
}

/** Wide screens: the students table fills the window on the left, the invite tools scroll in a column on the right. */
function InvitationsLayout({ tools, students }: { tools: ReactNode; students: ReactNode }) {
  const grid = useFitToWindow<HTMLDivElement>({ minHeight: 420, property: 'height' })
  return (
    <div ref={grid} className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px] xl:grid-rows-[minmax(0,1fr)]">
      <div className="contents xl:col-start-2 xl:row-start-1 xl:-mr-4 xl:flex xl:min-h-0 xl:flex-col xl:gap-6 xl:overflow-y-auto xl:pr-4">
        {tools}
      </div>
      <div className="min-w-0 lg:col-span-2 xl:col-span-1 xl:col-start-1 xl:row-start-1 xl:flex xl:min-h-0 xl:flex-col">
        {students}
      </div>
    </div>
  )
}

function StateNotice({ isDraft, suspended, locked }: { isDraft: boolean; suspended: boolean; locked: boolean }) {
  if (suspended) {
    return <Banner tone="warning" title="This organization is suspended">Its exams are read-only until an admin restores it.</Banner>
  }
  if (locked) {
    return <Banner tone="info" title="This exam is over">Its invitations and link can no longer change.</Banner>
  }
  if (isDraft) {
    return <Banner tone="info" title="This exam is a draft">Invitations are saved now and emailed when you publish the exam.</Banner>
  }
  return null
}

function Banner({ tone, title, children }: { tone: 'info' | 'warning'; title: string; children: string }) {
  return <div className="mb-6"><Notice tone={tone} title={title}>{children}</Notice></div>
}

function inviteSummary(result: { invited: unknown[]; alreadyInvited: string[] }, isDraft: boolean) {
  const count = result.invited.length
  const skipped = result.alreadyInvited.length
  const title = count === 0 ? 'Nobody new was invited' : `${countText(count)} ${isDraft ? 'saved' : 'invited'}`
  const parts = [
    count > 0 && isDraft ? 'The emails go out when you publish.' : '',
    skipped > 0 ? `${countText(skipped)} already on the list.` : '',
  ]
  return { title, body: parts.filter(Boolean).join(' ') || undefined }
}

function countText(count: number): string {
  return count === 1 ? '1 student' : `${count} students`
}

function nameOf(row: ExamInvitation): string {
  return row.user?.name ?? row.email
}

function Loading() {
  return (
    <div role="status" className="flex flex-col items-center gap-3 py-16 text-center text-ever">
      <title>Invitations · Evalune</title>
      <Spinner size={24} />
      <p className="text-[14px] text-ink-2">Loading the invitations…</p>
    </div>
  )
}

function Failed({ onRetry }: { onRetry: () => void }) {
  return (
    <StatusPage
      tone="error"
      icon="wifi"
      title="The invitations didn't load"
      body="Check your connection and try again."
      actions={<Button variant="primary" onClick={onRetry}>Retry</Button>}
    />
  )
}
