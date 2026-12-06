import { useLayoutEffect, useRef, useState } from 'react'
import { useBeforeUnload, useBlocker, useNavigate } from 'react-router'
import { Button, Dialog, Notice } from '@evalune/ui'
import { examPublicationSuccessPath } from '@/components/exam/exam-tabs'
import { useToast } from '@/components/toast/ToastProvider'
import { organizationsApi } from '@/features/organizations/organizations-api'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { publishExam } from './draft-exam-api'

type Failure = { message: string; fieldErrors?: Record<string, string[]>; reload: boolean; suspended?: boolean }

function publicationFailure(error: unknown): Failure {
  if (!(error instanceof ApiError) || error.status === 0 || error.status >= 500 || error.status === 408) {
    return { message: 'The result could not be confirmed. Reload the saved exam before trying again.', reload: true }
  }
  if (error.status === 422) return { message: error.message, fieldErrors: error.fieldErrors, reload: false }
  if (error.status === 401) return { message: 'Sign in again to publish this exam.', reload: true }
  return {
    message: error.message,
    reload: error.code === 'ORGANIZATION_SUSPENDED' || [403, 404, 409].includes(error.status),
  }
}

export function ExamPublishAction({ examId, organizationId, reload }: { examId: string; organizationId: string; reload: () => void }) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [checking, setChecking] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)
  const active = useRef<AbortController | null>(null)
  const accessCheck = useRef<AbortController | null>(null)
  const navigate = useNavigate()
  const toast = useToast()
  const blocker = useBlocker(() => active.current !== null)

  useBeforeUnload((event) => {
    if (!active.current) return
    event.preventDefault()
    event.returnValue = ''
  })
  useLayoutEffect(() => () => {
    active.current?.abort()
    active.current = null
    accessCheck.current?.abort()
    accessCheck.current = null
  }, [])

  async function requestConfirmation() {
    const authentication = getAuthenticationGeneration()
    if (accessCheck.current || active.current || authentication.ended || failure?.reload) return
    const request = new AbortController()
    accessCheck.current = request
    setChecking(true)
    const current = () => accessCheck.current === request && getAuthenticationGeneration() === authentication
    try {
      const organization = await organizationsApi.get(organizationId, request.signal)
      if (!current()) return
      if (organization?.id === organizationId && organization.status === 'active') {
        setFailure(null)
        setOpen(true)
      } else {
        const suspended = organization?.id === organizationId && organization.status === 'suspended'
        setFailure({
          message: suspended ? 'This organization is suspended. The exam is read-only.'
            : 'Organization writability could not be verified. Try again.',
          reload: false, suspended,
        })
      }
    } catch (error) {
      if (current()) setFailure({ ...publicationFailure(error), message: error instanceof ApiError
        ? error.message : 'Organization writability could not be verified. Try again.' })
    } finally {
      if (accessCheck.current === request) {
        accessCheck.current = null
        setChecking(false)
      }
    }
  }

  function close() {
    if (!active.current) setOpen(false)
  }

  async function confirm() {
    const authentication = getAuthenticationGeneration()
    if (active.current || authentication.ended || failure?.reload) return
    const request = new AbortController()
    active.current = request
    setFailure(null)
    setPending(true)
    const current = () => active.current === request && getAuthenticationGeneration() === authentication
    try {
      const result = await publishExam(examId, request.signal)
      if (!current()) return
      active.current = null
      if (blocker.state === 'blocked') blocker.reset()
      toast.show({ tone: 'success', title: result.status === 'published' ? 'Exam published' : 'Publication confirmed' })
      void navigate(examPublicationSuccessPath(result.examId), { replace: true })
    } catch (error) {
      if (!current()) return
      setFailure(publicationFailure(error))
    } finally {
      if (active.current === request && !request.signal.aborted) {
        active.current = null
        setPending(false)
        setOpen(false)
      }
    }
  }

  useLayoutEffect(() => {
    if (!pending && blocker.state === 'blocked') blocker.reset()
  }, [blocker, pending])

  return (
    <div className="space-y-3">
      {failure && (
        <Notice tone="error" title="Publication needs attention">
          <p>{failure.message}</p>
          {failure.fieldErrors && Object.keys(failure.fieldErrors).length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {Object.entries(failure.fieldErrors).flatMap(([field, messages]) => messages.map((message, index) => (
                <li key={`${field}:${index}`}><strong>{field}</strong> · {message}</li>
              )))}
            </ul>
          )}
          {failure.reload && <Button className="mt-2" onClick={reload}>Reload saved exam</Button>}
        </Notice>
      )}
      <div className="flex justify-end">
        <Button variant="primary" disabled={pending || failure?.reload} aria-disabled={checking || undefined}
          onClick={() => void requestConfirmation()}>
          {checking ? 'Checking access…' : failure?.suspended ? 'Recheck organization access' : 'Publish exam'}
        </Button>
      </div>
      <Dialog open={open} onClose={close} title="Publish this exam?" size="sm"
        description="Publishing freezes the saved questions and settings and creates the student link. Student access follows the exam schedule and invitation settings."
        footer={
          <>
            <Button onClick={close} disabled={pending}>Cancel</Button>
            <Button variant="primary" loading={pending} onClick={() => void confirm()}>
              {pending ? 'Publishing…' : 'Publish exam'}
            </Button>
          </>
        }
      />
    </div>
  )
}
