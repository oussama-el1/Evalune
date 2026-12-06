import { useEffect, useRef } from 'react'
import { useToast } from '@/components/toast/ToastProvider'
import { useSession } from '@/lib/session'
import { chooseOrganization, useCurrentOrganization } from './current-organization'

type FollowedItem = 'exam' | 'question'

/** Makes the item's organization current when it is another of my organizations, and says so. */
export function useFollowOrganization(organizationId: string | undefined, item: FollowedItem = 'exam'): void {
  const { state } = useSession()
  const current = useCurrentOrganization()
  const toast = useToast()
  const followed = useRef<string | null>(null)
  const target = state.status === 'signed-in' && organizationId
    ? state.session.organizations.find((organization) => organization.id === organizationId)
    : undefined

  useEffect(() => {
    if (!target || followed.current === target.id) return
    followed.current = target.id
    if (target.id === current?.id) return
    chooseOrganization(target.id)
    toast.show({ tone: 'info', title: `Switched to ${target.name}`, body: `This ${item} belongs to that organization.` })
  }, [target, current?.id, toast, item])
}
