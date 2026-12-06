import { useState } from 'react'
import { Button, Dialog, Field, Input, Notice } from '@evalune/ui'
import { ApiError } from '@/lib/api'
import { organizationsApi } from './organizations-api'

export function DeleteOrganizationDialog({ organizationId, organizationName, open, onClose, onDeleted }: {
  organizationId: string
  organizationName: string
  open: boolean
  onClose: () => void
  onDeleted: () => void | Promise<void>
}) {
  const [typed, setTyped] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const confirmed = typed.trim() === organizationName

  function close() {
    if (deleting) return
    setTyped('')
    setProblem(null)
    onClose()
  }

  async function remove() {
    if (!confirmed) return
    setDeleting(true)
    setProblem(null)
    try {
      await organizationsApi.delete(organizationId)
      await onDeleted()
    } catch (e) {
      if (!(e instanceof ApiError)) throw e
      setProblem(e.code === 'NETWORK_ERROR' ? "Can't reach Evalune. Nothing was deleted." : e.message)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      tone="danger"
      title="Delete organization?"
      description="Members lose access at once and pending invitations stop working. Exams and results are kept, so students keep their grades. This can't be undone."
      footer={
        <>
          <Button onClick={close} disabled={deleting}>Cancel</Button>
          <Button variant="danger" loading={deleting} disabled={!confirmed} onClick={() => void remove()}>
            Delete organization
          </Button>
        </>
      }
    >
      <div className="mt-4 space-y-4">
        {problem && <Notice tone="error" title="The organization wasn't deleted">{problem}</Notice>}
        <Field label={`Type ${organizationName} to confirm`}>
          <Input value={typed} autoComplete="off" onChange={(event) => setTyped(event.target.value)} />
        </Field>
      </div>
    </Dialog>
  )
}
