import type { IntegrityEventResponse, IntegrityWarning, AttemptStatus } from '@evalune/contracts'
import { Icon } from '@evalune/ui'

export function StudentIntegrityWarnings({ receipt, warnings, status, lockReason }: {
  status?: AttemptStatus
  lockReason?: string | null
  receipt?: IntegrityEventResponse
  warnings: IntegrityWarning[]
}) {
  if (!receipt || (warnings.length === 0 && receipt.violationCount === 0)) return null
  return (
    <section aria-label="Exam integrity warnings" aria-live="polite"
      className="relative border-b border-signal/50 bg-signal-100 px-6 py-2.5 text-[14px] text-signal-ink">
      <p className="flex items-center gap-2 font-semibold">
        <Icon name="alert" size={16} />
        {receipt.violationCount} {receipt.violationCount === 1 ? 'violation' : 'violations'}
        {receipt.warningsRemaining !== null && <> · {receipt.warningsRemaining} warnings remaining</>}
      </p>
      <ul className="mt-1 max-h-28 overflow-auto pl-6">
        {warnings.map(warning => <li key={warning.eventId}>{warning.message}</li>)}
      </ul>
      {status === 'locked' && lockReason === 'violation_rule' && <p className="pl-6">The server locked your attempt. Ask your teacher for help.</p>}
      {status === 'flagged' && <p className="pl-6">The server submitted your attempt for review.</p>}
    </section>
  )
}
