import { useState } from 'react'
import { MAX_INVITES_PER_REQUEST, type InviteTeachersResult } from '@evalune/contracts'
import { Button, Dialog, Field, Textarea } from '@evalune/ui'
import { ApiError } from '@/lib/api'
import { organizationsApi } from './organizations-api'

const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Splits on commas, semicolons, spaces and new lines. */
export function parseEmails(text: string): string[] {
  const parts = text.split(/[\s,;]+/).map((part) => part.trim().toLowerCase())
  return [...new Set(parts.filter((part) => part.length > 0))]
}

/** The same limits as the API, checked before sending. */
function checkEmails(emails: string[]): string | null {
  if (emails.length === 0) return 'Enter at least one email address.'
  if (emails.length > MAX_INVITES_PER_REQUEST) return `Invite ${MAX_INVITES_PER_REQUEST} addresses at most at a time.`
  const invalid = emails.filter((email) => !LOOKS_LIKE_EMAIL.test(email))
  if (invalid.length > 0) return `Check ${invalid.length === 1 ? 'this address' : 'these addresses'}: ${invalid.join(', ')}`
  return null
}

/** The Owner invites colleagues. */
export function InviteTeachersDialog({ organizationId, open, onClose, onInvited, onFromContacts }: {
  organizationId: string
  open: boolean
  onClose: () => void
  onInvited: (result: InviteTeachersResult) => void
  onFromContacts: () => void
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string[] | undefined>()
  const [sending, setSending] = useState(false)

  function close() {
    if (sending) return
    setText('')
    setError(undefined)
    onClose()
  }

  async function send() {
    const emails = parseEmails(text)
    const problem = checkEmails(emails)
    if (problem) return setError([problem])

    setSending(true)
    try {
      const result = await organizationsApi.invite(organizationId, emails)
      setText('')
      setError(undefined)
      onInvited(result)
      onClose()
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      if (e.code === 'VALIDATION_FAILED' && e.fieldErrors.emails) setError(e.fieldErrors.emails)
      else if (e.code === 'NETWORK_ERROR') setError(["Can't reach Evalune. Check your connection and try again."])
      else setError([e.message])
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Invite teachers"
      footer={
        <>
          <Button variant="tertiary" icon="contacts" className="mr-auto" onClick={onFromContacts} disabled={sending}>
            From contacts
          </Button>
          <Button onClick={close} disabled={sending}>Cancel</Button>
          <Button variant="primary" loading={sending} onClick={() => void send()}>Send invitations</Button>
        </>
      }
    >
      <Field
        label="Email addresses"
        hint={`Separate with commas or new lines, up to ${MAX_INVITES_PER_REQUEST}. New teachers join as Members.`}
        error={error}
      >
        <Textarea
          value={text}
          rows={4}
          placeholder="s.achebe@northfield.edu"
          onChange={(event) => {
            setText(event.target.value)
            if (error) setError(undefined)
          }}
        />
      </Field>
    </Dialog>
  )
}
