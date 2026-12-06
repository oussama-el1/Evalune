import { Navigate, Outlet, useLocation } from 'react-router'
import { Button, Spinner } from '@evalune/ui'
import { StatusPage } from '@/features/public/StatusPage'
import { useSession } from '@/lib/session'
import { signedOutPath } from './landing'

export function RequireSession({ allowNotOnboarded = false }: { allowNotOnboarded?: boolean }) {
  const { state, refresh } = useSession()
  const location = useLocation()
  const here = location.pathname + location.search

  switch (state.status) {
    case 'loading':
      return (
        <div role="status" aria-label="Loading" className="flex justify-center py-16 text-ever">
          <Spinner size={24} />
        </div>
      )
    case 'unavailable':
      return (
        <StatusPage
          tone="error"
          icon="wifi"
          title="Can't reach Evalune"
          body="Check your connection and try again. Nothing you saved is lost."
          actions={<Button variant="primary" onClick={() => void refresh()}>Retry</Button>}
        />
      )
    case 'signed-out':
      return <Navigate to={signedOutPath(state.reason, here)} replace />
    case 'signed-in':
      if (!state.session.user.onboarded && !allowNotOnboarded) {
        return <Navigate to={`/welcome/role?next=${encodeURIComponent(here)}`} replace />
      }
      return <Outlet />
  }
}
