import { EmptyState, PageHeader } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { useSession } from '@/lib/session'
import { landingPath } from '@/features/auth/landing'
import type { Owner } from './navigation'

export function ComingSoonPage({ title, owner }: { title: string; owner: Owner }) {
  const { state } = useSession()
  const home = state.status === 'signed-in' ? landingPath(state.session.user) : '/'
  return (
    <>
      <title>{`${title} · Evalune`}</title>
      <PageHeader title={title} />
      <div className="rounded-[10px] border border-line bg-surface">
        <EmptyState
          title="Coming soon"
          body={`This page isn't built yet. ${owner} is building it.`}
          action={<LinkButton to={home} icon="home">Back to your dashboard</LinkButton>}
        />
      </div>
    </>
  )
}
