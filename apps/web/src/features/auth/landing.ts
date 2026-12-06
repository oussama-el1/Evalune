import type { CurrentUser } from '@evalune/contracts'
import type { SignedOutReason } from '@/lib/session'

/** Each role's home page. Teacher and student: Member 2; admin: Member 4. */
const ROLE_HOME: Record<CurrentUser['role'], string> = {
  teacher: '/teacher',
  student: '/student',
  admin: '/admin',
}

/**
 * Where a user goes after signing in (decision D6 for `next`):
 * 1. not onboarded yet → the role choice (P11c), unless they came from an exam link: joining makes
 *    them a student (I32);
 * 2. a safe `next` (the protected page that sent them to sign in) → back there;
 * 3. otherwise → their role's home.
 */
export function landingPath(user: CurrentUser, next?: string | null): string {
  if (!user.onboarded && next && isExamLink(next)) return next
  if (!user.onboarded) return '/welcome/role'
  if (next && isSafeNext(next)) return next
  return ROLE_HOME[user.role]
}

/**
 * Only our own paths: "/exam/123" yes; "https://evil.example", "//evil.example" (a protocol-relative
 * URL, which browsers treat as another site) and "/\evil.example" (some browsers turn "\" into "/")
 * no. Otherwise a link to /sign-in?next=… could send users to a fake site right after they signed in
 * (an "open redirect").
 */
export function isSafeNext(next: string): boolean {
  return next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')
}

/** `path` with the `?next=` kept when it is safe, for the links between the sign-in and sign-up pages. */
export function withNext(path: string, next: string | null): string {
  return next && isSafeNext(next) ? `${path}?next=${encodeURIComponent(next)}` : path
}

/** The page the header's Sign in / Create account should come back to: a safe `next` already in the URL, or an exam page. */
export function headerNext(pathname: string, search: string): string | null {
  const current = new URLSearchParams(search).get('next')
  if (current && isSafeNext(current)) return current
  const here = pathname + search
  return isExamLink(here) ? here : null
}

function isExamLink(next: string): boolean {
  return isSafeNext(next) && next.startsWith('/exam/')
}

/**
 * Where a page that needs a session sends someone who has none. Every guard uses it, and Sign out
 * navigates to the same place, so the page guard and the button never race to different pages.
 * `from` (the page they wanted) comes back as `?next=` after signing in again.
 */
export function signedOutPath(reason: SignedOutReason, from: string): string {
  if (reason === 'signed-out') return '/signed-out'
  const next = `?next=${encodeURIComponent(from)}`
  return reason === 'expired' ? `/session-expired${next}` : `/sign-in${next}`
}
