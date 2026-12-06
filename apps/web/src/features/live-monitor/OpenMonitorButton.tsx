import { useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Notice } from '@evalune/ui'
import { examMonitorPath } from '@/components/exam/exam-tabs'
import { getAuthenticationGeneration } from '@/lib/api'
import { initializeLiveSession, isMonitorableStatus } from './api'
import { useLiveTeacherScope } from './use-live-read'

export function OpenMonitorButton({ examId, organizationId }: { examId: string; organizationId: string }) {
  const scope = useLiveTeacherScope()
  if (scope?.organization?.id !== organizationId) return null
  return <OpenMonitorAction key={`${scope.key}:${examId}`} examId={examId} />
}

function OpenMonitorAction({ examId }: { examId: string }) {
  const navigate = useNavigate()
  const active = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  useLayoutEffect(() => () => active.current?.abort(), [])

  async function initialize() {
    const authentication = getAuthenticationGeneration()
    if (active.current || authentication.ended) return
    const controller = new AbortController()
    active.current = controller
    const current = () => !controller.signal.aborted && authentication === getAuthenticationGeneration()
    setPending(true)
    setError('')
    const timeout = window.setTimeout(() => {
      if (!current()) return
      controller.abort()
      active.current = null
      setError('The monitor request timed out. Try again.')
      setPending(false)
    }, 12_000)
    controller.signal.addEventListener('abort', () => window.clearTimeout(timeout), { once: true })
    try {
      const session = await initializeLiveSession(examId, controller.signal)
      if (!current()) return
      if (!session.canMonitor || !isMonitorableStatus(session.status)) {
        setError('The exam is no longer available in the live monitor.')
        return
      }
      void navigate(examMonitorPath(session.examId))
    } catch (error) {
      if (current()) setError(error instanceof Error ? error.message : 'The monitor could not be initialized.')
    } finally {
      window.clearTimeout(timeout)
      if (active.current === controller) active.current = null
      if (current()) setPending(false)
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button variant="primary" icon="live" loading={pending} onClick={() => void initialize()}>
        {pending ? 'Opening monitor…' : 'Open live monitor'}
      </Button>
      {error && <Notice tone="error" title="Could not open the live monitor">{error}</Notice>}
    </div>
  )
}
