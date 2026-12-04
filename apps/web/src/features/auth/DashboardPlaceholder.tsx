import { useNavigate } from 'react-router'
import { Button } from '@evalune/ui'
import { StatusPage } from '@/features/public/StatusPage'
import { useSession } from '@/lib/session'

/**
 * PLACEHOLDER, to be replaced by the real pages: /teacher, /teacher/onboarding and /student (Member 2), /admin
 * (Member 4). It exists so sign-in has somewhere to land and the redirects can be tried end to end.
 * Owners: point your route in app/routes.tsx at your page and delete this file when nobody uses it.
 */
export function DashboardPlaceholder({ title, owner }: { title: string; owner: string }) {
  const { state, signOut } = useSession()
  const navigate = useNavigate()

  if (state.status !== 'signed-in') return null

  const { user } = state.session
  return (
    <StatusPage
      icon="home"
      title={title}
      body={`Signed in as ${user.name} (${user.role}). This page is a placeholder until ${owner} builds the real one.`}
      actions={
        <Button
          variant="primary"
          onClick={async () => {
            const result = await signOut()
            if (result.status === 'signed-out' && result.isCurrent()) navigate('/signed-out', { replace: true })
          }}
        >
          Sign out
        </Button>
      }
    />
  )
}
