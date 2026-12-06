import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { EXAM_CONNECTION_HEADER } from '@evalune/contracts'
import { Button, Dialog } from '@evalune/ui'
import { useOptionalNotifications } from '@/features/notifications/NotificationsProvider'
import { notificationsApi } from '@/features/notifications/notifications-api'
import { api, getAuthenticationGeneration } from '@/lib/api'

type Message = { id: string; body: string; createdAt: string }

export function StudentTeacherMessages({ attemptId, credential, receivedAt }: {
  attemptId: string
  credential: string
  receivedAt: number
}) {
  const [messages, setMessages] = useState<Message[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)
  const activeAck = useRef<AbortController | undefined>(undefined)
  const acknowledged = useRef(new Set<string>())
  const notifications = useOptionalNotifications()
  const subscribe = notifications?.subscribe
  useLayoutEffect(() => () => activeAck.current?.abort(), [attemptId, credential])
  useEffect(() => {
    const controller = new AbortController()
    const auth = getAuthenticationGeneration()
    const current = () => !controller.signal.aborted && auth === getAuthenticationGeneration()
    let reading = false
    let queued = false
    const read = async () => {
      if (!current()) return
      if (reading) { queued = true; return }
      reading = true
      try {
        const result = await api<{ messages: Message[] }>(`/attempts/${encodeURIComponent(attemptId)}/teacher-messages`, {
          headers: { [EXAM_CONNECTION_HEADER]: credential }, signal: controller.signal,
        })
        if (current() && Array.isArray(result?.messages)) {
          setMessages(result.messages.filter(message => !acknowledged.current.has(message.id)))
        }
      } catch {
        // A later invalidation or Recovery can reread the persisted inbox.
      } finally {
        reading = false
        if (queued && current()) { queued = false; void read() }
      }
    }
    // A recovered lease can have messages queued while it was offline.
    void read()
    const unsubscribe = subscribe?.(event => {
      if (event.type === 'new' && event.item.type === 'exam.teacher-message') void read()
    })
    return () => { controller.abort(); unsubscribe?.() }
  }, [attemptId, credential, receivedAt, reload, subscribe])

  const message = messages[0]
  if (!message) return null

  async function acknowledge() {
    if (activeAck.current || !message) return
    const auth = getAuthenticationGeneration()
    const controller = new AbortController()
    activeAck.current = controller
    const current = () => !controller.signal.aborted && auth === getAuthenticationGeneration()
    setPending(true)
    setError(false)
    try {
      await notificationsApi.markRead(message.id, controller.signal)
      if (current()) {
        acknowledged.current.add(message.id)
        setMessages(items => items.filter(item => item.id !== message.id))
        if (messages.length === 1) setReload(value => value + 1)
        void notifications?.refreshUnread()
      }
    } catch {
      if (current()) setError(true)
    } finally {
      if (activeAck.current === controller) activeAck.current = undefined
      if (current()) setPending(false)
    }
  }

  return <Dialog open title="Message from your teacher" onClose={() => {}}
    footer={<Button variant="primary" loading={pending} disabled={pending} onClick={() => void acknowledge()}>Acknowledge</Button>}>
    <p className="whitespace-pre-wrap wrap-anywhere">{message.body}</p>
    {error && <p role="alert">Could not acknowledge the message. Try again.</p>}
  </Dialog>
}
