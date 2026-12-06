import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import type { CurrentUser, UserOrganization } from '@evalune/contracts'
import { Button, Spinner, type IconName } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { landingPath } from '@/features/auth/landing'
import { StatusPage } from '@/features/public/StatusPage'
import { ApiError, type ApiErrorCode } from '@/lib/api'
import { useSession } from '@/lib/session'
import { chooseOrganization } from './current-organization'
import { organizationsApi } from './organizations-api'
import { forgetInvitationToken, rememberedInvitationToken, rememberInvitationToken } from './pending-invitation'

const SIGN_IN_AND_RETURN = `/sign-in?next=${encodeURIComponent('/organization-invite')}`

type Problem = 'invalid' | 'expired' | 'already-member' | 'teacher-only' | 'not-verified' | 'suspended'

type View =
  | { kind: 'joining' }
  | { kind: 'joined'; organization: UserOrganization }
  | { kind: 'signed-out' }
  | { kind: 'problem'; problem: Problem }
  | { kind: 'network' }

function problemFor(code: ApiErrorCode): Problem {
  switch (code) {
    case 'INVITATION_EXPIRED':
      return 'expired'
    case 'ALREADY_MEMBER':
      return 'already-member'
    case 'TEACHER_ACCOUNT_REQUIRED':
      return 'teacher-only'
    case 'EMAIL_NOT_VERIFIED':
      return 'not-verified'
    case 'ORGANIZATION_SUSPENDED':
      return 'suspended'
    default:
      return 'invalid'
  }
}

export function AcceptInvitationPage() {
  const { state, refresh } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const [token] = useState(() => readToken(location.hash))
  const [view, setView] = useState<View>({ kind: 'joining' })
  const started = useRef(false)

  const accept = useCallback(async () => {
    if (!token) return setView({ kind: 'problem', problem: 'invalid' })
    setView({ kind: 'joining' })
    try {
      const organization = await organizationsApi.acceptInvitation(token)
      chooseOrganization(organization.id)
      forgetInvitationToken()
      await refresh()
      setView({ kind: 'joined', organization })
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      if (error.code === 'NETWORK_ERROR') return setView({ kind: 'network' })
      const problem = problemFor(error.code)
      if (problem === 'expired' || problem === 'already-member') forgetInvitationToken()
      setView({ kind: 'problem', problem })
    }
  }, [token, refresh])

  useEffect(() => {
    if (location.hash) navigate(location.pathname, { replace: true })
  }, [])

  useEffect(() => {
    if (state.status === 'signed-out') {
      setView({ kind: 'signed-out' })
      return
    }
    if (state.status === 'unavailable') {
      setView({ kind: 'network' })
      return
    }
    if (state.status !== 'signed-in' || started.current) return
    started.current = true
    void accept()
  }, [state.status, accept])

  async function retry() {
    const latest = state.status === 'signed-in' ? state : await refresh()
    if (latest.status === 'signed-in') void accept()
    else if (latest.status === 'signed-out') setView({ kind: 'signed-out' })
  }

  if (state.status === 'loading' || view.kind === 'joining') return <Joining />

  switch (view.kind) {
    case 'joined':
      return (
        <StatusPage
          tone="success"
          icon="check"
          title={`You joined ${view.organization.name}`}
          body="You are now a Member of this organization. You can create exams in it."
          actions={<Button variant="primary" onClick={() => navigate('/teacher', { replace: true })}>Go to your dashboard</Button>}
        />
      )
    case 'signed-out':
      return <SignedOut />
    case 'network':
      return (
        <StatusPage
          tone="error"
          icon="wifi"
          title="Can't reach Evalune"
          body="Check your connection and try again. Your invitation still works."
          actions={<Button variant="primary" onClick={() => void retry()}>Retry</Button>}
        />
      )
    case 'problem':
      return <ProblemView problem={view.problem} user={state.status === 'signed-in' ? state.session.user : null} />
  }
}

function readToken(hash: string): string | null {
  const fromLink = new URLSearchParams(hash.slice(1)).get('token')
  if (fromLink) {
    rememberInvitationToken(fromLink)
    return fromLink
  }
  return rememberedInvitationToken()
}

function Joining() {
  return (
    <div role="status" className="mx-auto flex max-w-[440px] flex-col items-center gap-3 py-16 text-center text-ever">
      <title>Joining the organization · Evalune</title>
      <Spinner size={24} />
      <p className="text-[14px] text-ink-2">Joining the organization…</p>
    </div>
  )
}

function SignedOut() {
  return (
    <StatusPage
      icon="userPlus"
      title="Sign in to accept the invitation"
      body="Sign in with the email address the invitation was sent to. New to Evalune? Create an account with that address, confirm it, then open the invitation link from the email again."
      actions={
        <>
          <LinkButton to={SIGN_IN_AND_RETURN} variant="primary">
            Sign in
          </LinkButton>
          <LinkButton to="/sign-up">Create an account</LinkButton>
        </>
      }
    />
  )
}

const PROBLEMS: Record<Problem, { title: string; body: string; icon: IconName; tone: 'error' | 'neutral' }> = {
  invalid: {
    title: "This invitation link doesn't work",
    body: 'It may have been revoked or replaced by a newer one, or sent to another email address.',
    icon: 'link',
    tone: 'error',
  },
  expired: {
    title: 'This invitation has expired',
    body: 'Invitations work for 7 days. Ask the Owner of the organization to send you a new one.',
    icon: 'clock',
    tone: 'error',
  },
  'already-member': {
    title: 'You are already a member',
    body: 'This organization is already in your account.',
    icon: 'check',
    tone: 'neutral',
  },
  'teacher-only': {
    title: 'Only teacher accounts can join',
    body: 'This account is not a teacher account. Use a teacher account with the invited email address.',
    icon: 'lock',
    tone: 'error',
  },
  'not-verified': {
    title: 'Confirm your email first',
    body: 'Open the confirmation link we emailed you, then open this invitation link again.',
    icon: 'inbox',
    tone: 'neutral',
  },
  suspended: {
    title: 'This organization is suspended',
    body: 'Nobody can join it for now. Contact its Owner.',
    icon: 'lock',
    tone: 'error',
  },
}

function ProblemView({ problem, user }: { problem: Problem; user: CurrentUser | null }) {
  const { signOut } = useSession()
  const navigate = useNavigate()
  const copy = PROBLEMS[problem]
  const home = user ? { to: landingPath(user), label: 'Go to your dashboard' } : { to: '/', label: 'Go home' }

  async function switchAccount() {
    const result = await signOut()
    if (result.status === 'signed-out' && result.isCurrent()) navigate(SIGN_IN_AND_RETURN, { replace: true })
  }

  const actions: ReactNode =
    problem === 'already-member' ? (
      <LinkButton to={home.to} variant="primary">{home.label}</LinkButton>
    ) : (
      <>
        <Button onClick={() => void switchAccount()}>Use another account</Button>
        <LinkButton to={home.to}>{home.label}</LinkButton>
      </>
    )

  const signedInAs = user ? ` You are signed in as ${user.email}.` : ''
  return <StatusPage tone={copy.tone} icon={copy.icon} title={copy.title} body={copy.body + signedInAs} actions={actions} />
}
