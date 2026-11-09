import type { CurrentUser } from '@evalune/contracts'

/** Each role's home page. Teacher and student: Member 2; admin: Member 4. */
const ROLE_HOME: Record<CurrentUser['role'], string> = {
  teacher: '/teacher',
  student: '/student',
  admin: '/admin',
}

/**
 * Where a user goes after signing in (decision D6 for `next`):
 * 1. not onboarded yet → the role choice (P11c), whatever they asked for;
 * 2. a safe `next` (the protected page that sent them to sign in) → back there;
 * 3. otherwise → their role's home.
 */
export function landingPath(user: CurrentUser, next?: string | null): string {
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
