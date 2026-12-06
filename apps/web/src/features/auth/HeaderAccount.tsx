import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Button } from '@evalune/ui'
import { useSession } from '@/lib/session'
import { headerNext, landingPath, withNext } from './landing'

const linkClass = 'inline-flex h-11 items-center px-3 text-[14px] font-medium text-ink hover:text-ever'

/**
 * The account part of the public header: "Sign in / Create account" for visitors; the user's name,
 * their page and "Sign out" once signed in. Nothing while the session loads, so a signed-in user
 * never sees a flash of "Sign in".
 */
export function HeaderAccount() {
  const { state, signOut } = useSession()
  const location = useLocation()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  const [failed, setFailed] = useState(false)

  if (state.status === 'loading') return null

  if (state.status !== 'signed-in') {
    const next = headerNext(location.pathname, location.search)
    return (
      <>
        <Link to={withNext('/sign-in', next)} className={linkClass}>Sign in</Link>
        <Link to={withNext('/sign-up', next)} className="inline-flex h-10 items-center rounded-lg bg-ever px-4 text-[14px] font-medium text-white hover:bg-ever-700">
          Create account
        </Link>
      </>
    )
  }

  async function onSignOut() {
    setSigningOut(true)
    setFailed(false)
    try {
      const result = await signOut()
      if (result.status === 'signed-out' && result.isCurrent()) navigate('/signed-out', { replace: true })
    } catch {
      setFailed(true) // the server didn't confirm: never pretend the user is signed out
    } finally {
      setSigningOut(false)
    }
  }

  const { user } = state.session
  return (
    <>
      <Link to={landingPath(user)} className={linkClass}>
        <span className="sr-only">Signed in as</span> <span className="max-w-[12rem] truncate">{user.name}</span>
      </Link>
      <Button size="sm" onClick={() => void onSignOut()} loading={signingOut} aria-live="polite">
        {failed ? "Couldn't sign out. Retry" : 'Sign out'}
      </Button>
    </>
  )
}
