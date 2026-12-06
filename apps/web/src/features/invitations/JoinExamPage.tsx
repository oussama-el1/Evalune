import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import type { CurrentUser, PublicExamSummary } from '@evalune/contracts'
import { Button, Icon, Notice, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { landingPath } from '@/features/auth/landing'
import { NotFoundPage } from '@/features/public/SystemPages'
import { StatusPage } from '@/features/public/StatusPage'
import { ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { invitationsApi } from './invitations-api'
import {
  afterJoinView,
  formatDuration,
  formatWindow,
  joinViewFor,
  refusalNotice,
  type JoinAction,
  type JoinNotice,
  type JoinView,
} from './join-view'

type Load =
  | { kind: 'loading' }
  | { kind: 'ready'; summary: PublicExamSummary }
  | { kind: 'not-found' }
  | { kind: 'network' }

type Outcome = { kind: 'none' } | { kind: 'joined' } | { kind: 'refused'; notice: JoinNotice }

export function JoinExamPage() {
  const { code = '' } = useParams()
  const [params] = useSearchParams()
  const invitationId = params.get('i')
  const { state, refresh } = useSession()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'none' })
  const [joining, setJoining] = useState(false)

  const fetchSummary = useCallback(async () => {
    try {
      const summary = await invitationsApi.publicSummary(code, invitationId)
      setLoad({ kind: 'ready', summary })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      setLoad({ kind: error.status === 404 ? 'not-found' : 'network' })
    }
  }, [code, invitationId])

  const sessionSettled = state.status !== 'loading'
  const viewerId = state.status === 'signed-in' ? state.session.user.id : null

  useEffect(() => {
    if (sessionSettled) void fetchSummary()
  }, [sessionSettled, viewerId, fetchSummary])

  async function join() {
    setJoining(true)
    try {
      await invitationsApi.join(code)
      setOutcome({ kind: 'joined' })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.code === 'NETWORK_ERROR') setLoad({ kind: 'network' })
      else setOutcome({ kind: 'refused', notice: refusalNotice(error.code, error.message) })
    }
    await refresh()
    await fetchSummary()
    setJoining(false)
  }

  if (!sessionSettled || load.kind === 'loading') return <Loading />
  if (load.kind === 'not-found') return <NotFoundPage />
  if (load.kind === 'network') return <Unreachable onRetry={() => void fetchSummary()} />

  const user = state.status === 'signed-in' ? state.session.user : null
  const view = viewFor(load.summary, user, outcome)
  return <ExamCard summary={load.summary} user={user} view={view} joining={joining} onJoin={() => void join()} />
}

function viewFor(summary: PublicExamSummary, user: CurrentUser | null, outcome: Outcome): JoinView {
  const view = joinViewFor(summary, user, new Date())
  if (outcome.kind === 'joined') return afterJoinView(view)
  if (outcome.kind === 'refused') return { notice: outcome.notice, actions: withoutJoin(view.actions) }
  return view
}

function withoutJoin(actions: JoinAction[]): JoinAction[] {
  return actions.filter((action) => action !== 'join' && action !== 'request')
}

function ExamCard({ summary, user, view, joining, onJoin }: {
  summary: PublicExamSummary
  user: CurrentUser | null
  view: JoinView
  joining: boolean
  onJoin: () => void
}) {
  const facts = [
    ['Type', summary.type === 'remote' ? 'Remote' : 'On site'],
    ['Window', formatWindow(summary.windowStartsAt, summary.windowEndsAt)],
    ['Duration', formatDuration(summary.durationMinutes)],
    ['Approval', summary.requiresApproval ? 'Required' : 'Not required'],
  ]

  return (
    <div className="mx-auto max-w-[720px]">
      <title>{`${summary.title} · Evalune`}</title>
      <p className="font-mono text-meta text-muted break-all">{window.location.host}/exam/{summary.code}</p>
      <h1 className="mt-2 text-title font-semibold break-words">{summary.title}</h1>
      <p className="mt-1 text-body text-muted">{summary.organizationName}</p>
      {view.notice && (
        <div className="mt-6">
          <Notice tone={view.notice.tone} title={view.notice.title}>{view.notice.body}</Notice>
        </div>
      )}
      <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
        {facts.map(([label, value]) => (
          <div key={label} className="bg-surface p-4">
            <dt className="text-meta text-muted">{label}</dt>
            <dd className="mt-1 text-[14px] font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 flex items-start gap-1.5 text-meta text-muted">
        <Icon name="info" size={14} className="mt-0.5 shrink-0" />
        This link stops working when the exam window closes. Desktop Chrome is required to take the exam.
      </p>
      <Actions summary={summary} user={user} actions={view.actions} joining={joining} onJoin={onJoin} />
    </div>
  )
}

function Actions({ summary, user, actions, joining, onJoin }: {
  summary: PublicExamSummary
  user: CurrentUser | null
  actions: JoinAction[]
  joining: boolean
  onJoin: () => void
}) {
  const location = useLocation()
  const { signOut } = useSession()
  const navigate = useNavigate()
  if (actions.length === 0) return null

  const here = location.pathname + location.search
  const signIn = `/sign-in?next=${encodeURIComponent(here)}`
  const signUp = signUpPath(here, summary.invitedEmail)

  async function switchAccount() {
    const result = await signOut()
    if (result.status === 'signed-out' && result.isCurrent()) navigate(signIn, { replace: true })
  }

  return (
    <div className="mt-8 flex flex-wrap gap-2">
      {actions.map((action) => {
        switch (action) {
          case 'sign-up':
            return <LinkButton key={action} to={signUp} variant="primary" size="lg">Create account and join</LinkButton>
          case 'sign-in':
            return <LinkButton key={action} to={signIn} size="lg">I have an account</LinkButton>
          case 'join':
          case 'request':
            return (
              <Button key={action} variant="primary" size="lg" loading={joining} onClick={onJoin}>
                {action === 'join' ? 'Join exam' : 'Request to join'}
              </Button>
            )
          case 'dashboard':
            return <LinkButton key={action} to={user ? landingPath(user) : '/'} variant="primary">Go to dashboard</LinkButton>
          case 'switch-account':
            return <Button key={action} onClick={() => void switchAccount()}>Use another account</Button>
        }
      })}
    </div>
  )
}

function Loading() {
  return (
    <div role="status" className="mx-auto flex max-w-[440px] flex-col items-center gap-3 py-16 text-center text-ever">
      <title>Exam · Evalune</title>
      <Spinner size={24} />
      <p className="text-[14px] text-ink-2">Loading the exam…</p>
    </div>
  )
}

function Unreachable({ onRetry }: { onRetry: () => void }) {
  return (
    <StatusPage
      tone="error"
      icon="wifi"
      title="Can't reach Evalune"
      body="Check your connection and try again. Your exam link still works."
      actions={<Button variant="primary" onClick={onRetry}>Retry</Button>}
    />
  )
}

function signUpPath(next: string, invitedEmail: string | null): string {
  const query = new URLSearchParams({ next })
  if (invitedEmail) query.set('email', invitedEmail)
  return `/sign-up?${query}`
}
