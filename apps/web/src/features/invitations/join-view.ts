import type { CurrentUser, PublicExamSummary } from '@evalune/contracts'
import type { NoticeTone } from '@evalune/ui'
import type { ApiErrorCode } from '@/lib/api'

export type JoinAction = 'sign-up' | 'sign-in' | 'join' | 'request' | 'dashboard' | 'switch-account'

export interface JoinNotice {
  tone: NoticeTone
  title: string
  body: string
}

export interface JoinView {
  notice: JoinNotice | null
  actions: JoinAction[]
}

const JOINED: JoinNotice = { tone: 'success', title: 'You already joined this exam', body: 'It is on your dashboard.' }
const JUST_JOINED: JoinNotice = { tone: 'success', title: 'You joined this exam', body: 'It is on your dashboard.' }
const PENDING: JoinNotice = {
  tone: 'info',
  title: 'Waiting for teacher approval',
  body: 'You will get a notification when the teacher answers your request.',
}
const REVOKED: JoinNotice = {
  tone: 'error',
  title: 'Your invitation was revoked',
  body: 'The teacher withdrew this invitation. Contact them if you think this is a mistake.',
}
const DENIED: JoinNotice = {
  tone: 'error',
  title: 'Your request was declined',
  body: 'The teacher declined your request to join this exam.',
}
const FULL: JoinNotice = { tone: 'error', title: 'This exam is full', body: 'All places are taken. The teacher can raise the limit.' }
const INVITE_ONLY: JoinNotice = {
  tone: 'warning',
  title: 'Open link disabled',
  body: 'The teacher turned off joining by link. Invited students can still join from their email.',
}
const STUDENTS_ONLY: JoinNotice = {
  tone: 'warning',
  title: 'Only student accounts can join',
  body: 'This account is not a student account. Sign in with the student account the invitation was sent to.',
}
const CONFIRM_EMAIL: JoinNotice = {
  tone: 'warning',
  title: 'Confirm your email first',
  body: 'Open the confirmation link we emailed you, then open this exam link again.',
}

export function joinViewFor(summary: PublicExamSummary, user: CurrentUser | null, now: Date): JoinView {
  const mine = summary.me?.status

  if (mine === 'joined') return { notice: JOINED, actions: ['dashboard'] }
  if (mine === 'pending_approval') return { notice: PENDING, actions: ['dashboard'] }
  if (mine === 'revoked') return { notice: REVOKED, actions: [] }
  if (mine === 'denied') return { notice: DENIED, actions: [] }
  if (summary.linkState === 'closed') return { notice: closedNotice(summary, now), actions: [] }
  if (user && user.onboarded && user.role !== 'student') return { notice: STUDENTS_ONLY, actions: ['switch-account'] }

  const invited = mine === 'invited' || mine === 'opened' || (!user && summary.invitedEmail !== null)
  if (!invited && summary.linkState === 'invite_only') return inviteOnly(user)
  if (!invited && summary.linkState === 'full') return { notice: FULL, actions: [] }

  if (!user) return { notice: null, actions: ['sign-up', 'sign-in'] }
  if (!user.emailVerified) return { notice: CONFIRM_EMAIL, actions: [] }

  const asksApproval = !invited && summary.requiresApproval
  return { notice: null, actions: [asksApproval ? 'request' : 'join'] }
}

export function afterJoinView(view: JoinView): JoinView {
  if (view.notice !== JOINED) return view
  return { ...view, notice: JUST_JOINED }
}

function inviteOnly(user: CurrentUser | null): JoinView {
  if (!user) return { notice: INVITE_ONLY, actions: ['sign-in'] }
  return {
    notice: { ...INVITE_ONLY, body: `This exam is by invitation only, and ${user.email} is not on the list.` },
    actions: ['switch-account'],
  }
}

function closedNotice(summary: PublicExamSummary, now: Date): JoinNotice {
  const ended = new Date(summary.windowEndsAt) <= now
  if (!ended) return { tone: 'warning', title: 'Joining is closed', body: 'This exam is not taking new students right now.' }
  return {
    tone: 'warning',
    title: 'This link has expired',
    body: `The exam window closed on ${formatMoment(summary.windowEndsAt)}. Ask your teacher if you think this is a mistake.`,
  }
}

const REFUSALS: Partial<Record<ApiErrorCode, JoinNotice>> = {
  EMAIL_NOT_VERIFIED: CONFIRM_EMAIL,
  STUDENT_ACCOUNT_REQUIRED: STUDENTS_ONLY,
  NOT_INVITED: { ...INVITE_ONLY, body: 'This exam is by invitation only, and your email is not on the list.' },
  JOIN_CLOSED: { tone: 'warning', title: 'Joining is closed', body: 'This exam can no longer be joined.' },
  INVITATION_REVOKED: REVOKED,
  REQUEST_DENIED: DENIED,
  EXAM_FULL: FULL,
  ATTEMPT_ALREADY_STARTED: {
    tone: 'error',
    title: 'This exam was already started',
    body: 'A deleted account with your email address already started this exam, so it cannot be joined again.',
  },
}

export function refusalNotice(code: ApiErrorCode, message: string): JoinNotice {
  return REFUSALS[code] ?? { tone: 'error', title: "You couldn't join this exam", body: message }
}

const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })

export function formatMoment(iso: string): string {
  const date = new Date(iso)
  return `${dayFormat.format(date)} at ${timeFormat.format(date)}`
}

export function formatWindow(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt)
  const end = new Date(endsAt)
  const startDay = dayFormat.format(start)
  const endDay = dayFormat.format(end)
  if (startDay === endDay) return `${startDay}, ${timeFormat.format(start)}–${timeFormat.format(end)}`
  return `${startDay}, ${timeFormat.format(start)} – ${endDay}, ${timeFormat.format(end)}`
}

export function formatDuration(minutes: number): string {
  return minutes === 1 ? '1 minute' : `${minutes} minutes`
}
