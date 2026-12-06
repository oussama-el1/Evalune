import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import type { ExamInvitation } from '@evalune/contracts'
import { Button, Chip, Panel, Textarea, type ChipTone, type IconName } from '@evalune/ui'
import { addedMessage, readCsvFile } from './csv-import'
import { countByKind, MAX_PER_SEND, readPaste, validEmails, type PastedKind } from './email-paste'

const CHIP: Record<PastedKind, { tone: ChipTone; icon: IconName; note: string }> = {
  valid: { tone: 'success', icon: 'check', note: '' },
  invalid: { tone: 'error', icon: 'x', note: 'invalid' },
  duplicate: { tone: 'warning', icon: 'duplicate', note: 'duplicate' },
  listed: { tone: 'neutral', icon: 'invite', note: 'already on the list' },
}

export function InviteByEmailPanel({ rows, onSend, onFromContacts }: {
  rows: ExamInvitation[]
  onSend: (emails: string[]) => Promise<boolean>
  onFromContacts: () => void
}) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [importNote, setImportNote] = useState<{ tone: 'info' | 'error'; text: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const addresses = useMemo(() => readPaste(text, rows), [text, rows])
  const counts = countByKind(addresses)
  const emails = validEmails(addresses)
  const tooMany = emails.length > MAX_PER_SEND

  async function send() {
    setSending(true)
    const sent = await onSend(emails)
    setSending(false)
    if (sent) {
      setText('')
      setImportNote(null)
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const result = await readCsvFile(file)
    if (result.kind === 'problem') return setImportNote({ tone: 'error', text: result.message })

    setText((current) => appendLines(current, result.addresses))
    setImportNote({ tone: 'info', text: addedMessage(result) })
  }

  return (
    <Panel title="Invite by email" sub="Paste addresses separated by commas, spaces, or new lines.">
      <Textarea
        aria-label="Email addresses"
        rows={4}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="l.moreau@northfield.ac.uk, t.rivera@northfield.ac.uk"
        className="font-mono text-[13px]"
      />
      {addresses.length > 0 && (
        <div className="mt-3">
          <p className="mb-2 text-meta text-muted tnum">
            {counts.valid} valid · {counts.invalid} invalid · {counts.duplicate} duplicate · {counts.listed} already on the list
          </p>
          <ul className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
            {addresses.map((address, index) => (
              <li key={`${address.email}-${index}`}>
                <Chip tone={CHIP[address.kind].tone} icon={CHIP[address.kind].icon}>
                  {address.email}
                  {address.kind !== 'valid' && ` · ${CHIP[address.kind].note}`}
                </Chip>
              </li>
            ))}
          </ul>
        </div>
      )}
      {importNote && (
        <p role="status" className={`mt-2 text-meta ${importNote.tone === 'error' ? 'text-oxide' : 'text-muted'}`}>
          {importNote.text}
        </p>
      )}
      {tooMany && <p className="mt-2 text-meta text-oxide">Invite {MAX_PER_SEND} addresses at most at a time.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" icon="send" loading={sending} disabled={emails.length === 0 || tooMany} onClick={() => void send()}>
          {sendLabel(emails.length)}
        </Button>
        <Button icon="upload" onClick={() => fileInput.current?.click()}>Import CSV</Button>
        <input
          ref={fileInput}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          aria-label="CSV file with email addresses"
          onChange={(event) => void importFile(event)}
        />
        <Button variant="tertiary" icon="contacts" onClick={onFromContacts}>From contacts</Button>
      </div>
    </Panel>
  )
}

function appendLines(current: string, lines: string[]): string {
  const added = lines.join('\n')
  return current.trim() ? `${current.trimEnd()}\n${added}` : added
}

function sendLabel(count: number): string {
  if (count === 0) return 'Send invitations'
  return count === 1 ? 'Send 1 invitation' : `Send ${count} invitations`
}
