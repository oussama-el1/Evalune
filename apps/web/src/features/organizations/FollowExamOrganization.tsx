import { useEffect, useState, type ReactNode } from 'react'
import { Outlet, useMatch } from 'react-router'
import { Spinner } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { api } from '@/lib/api'
import { useSession } from '@/lib/session'
import { chooseOrganization, useCurrentOrganization } from './current-organization'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const examOrganizations = new Map<string, string>()

/** On every /teacher/exams/:examId page, switches to the exam's organization before the page draws. */
export function FollowExamOrganization({ children }: { children?: ReactNode }) {
  const routeId = useMatch('/teacher/exams/:examId/*')?.params.examId
  const examId = routeId && UUID.test(routeId) ? routeId : undefined
  const read = useExamOrganization(examId)
  const target = useMyOrganization(read.organizationId)
  const current = useCurrentOrganization()
  const toast = useToast()
  const [followed, setFollowed] = useState<string | null>(null)
  const switching = Boolean(examId && target && followed !== examId && target.id !== current?.id)

  useEffect(() => {
    if (!examId || !target || followed === examId) return
    setFollowed(examId)
    if (target.id === current?.id) return
    chooseOrganization(target.id)
    toast.show({ tone: 'info', title: `Switched to ${target.name}`, body: 'This exam belongs to that organization.' })
  }, [examId, target, current?.id, followed, toast])

  if (read.loading || switching) {
    return <div role="status" className="flex items-center gap-2 text-muted"><Spinner /> Loading…</div>
  }
  return children ?? <Outlet />
}

function useMyOrganization(organizationId: string | undefined) {
  const { state } = useSession()
  if (state.status !== 'signed-in' || !organizationId) return undefined
  return state.session.organizations.find((organization) => organization.id === organizationId)
}

/** The exam's organization, read once per exam. A failed read lets the page show its own error. */
function useExamOrganization(examId: string | undefined) {
  const [settled, setSettled] = useState<string | undefined>(undefined)
  const cached = examId ? examOrganizations.get(examId) : undefined

  useEffect(() => {
    if (!examId || examOrganizations.has(examId)) return
    const controller = new AbortController()
    api<{ organizationId?: unknown }>(`/exams/${encodeURIComponent(examId)}`, { signal: controller.signal }).then(
      (exam) => {
        if (typeof exam?.organizationId === 'string') examOrganizations.set(examId, exam.organizationId)
        if (!controller.signal.aborted) setSettled(examId)
      },
      () => { if (!controller.signal.aborted) setSettled(examId) },
    )
    return () => controller.abort()
  }, [examId])

  if (!examId) return { loading: false, organizationId: undefined }
  return { loading: !cached && settled !== examId, organizationId: cached }
}
