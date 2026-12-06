import { useSearchParams } from 'react-router'
import { LinkButton } from '@/components/LinkButton'
import { StatusPage } from '@/features/public/StatusPage'
import { isSafeNext } from './landing'

export function SignedOutPage() {
  return (
    <StatusPage
      icon="logout"
      title="You are signed out"
      body="For shared computers, close the browser window as well."
      actions={<LinkButton to="/sign-in" variant="primary">Sign in again</LinkButton>}
    />
  )
}

export function SessionExpiredPage() {
  const [params] = useSearchParams()
  const next = params.get('next')
  const signIn = next && isSafeNext(next) ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in'
  return (
    <StatusPage
      icon="clock"
      code="SESSION_EXPIRED"
      title="Your session expired"
      body="Sessions end after 8 hours without activity, and after 24 hours at most. If you were taking an exam, your saved answers are safe on the server."
      actions={<LinkButton to={signIn} variant="primary">Sign in</LinkButton>}
    />
  )
}
