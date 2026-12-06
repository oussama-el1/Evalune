import { Chip, Icon, IconButton, cx } from '@evalune/ui'
import { questionTypeLabels } from '@/features/exam-settings/exam-question-selection'
import { letter, rowIssues, rowStatus, type ImportRow, type ImportRowStatus } from './import-row'

const chips: Record<ImportRowStatus, { tone: 'success' | 'warning' | 'error'; icon: 'check' | 'alert' | 'x' }> = {
  OK: { tone: 'success', icon: 'check' },
  Check: { tone: 'warning', icon: 'alert' },
  Error: { tone: 'error', icon: 'x' },
}

export function ImportRowCard({ row, position, duplicateOf, disabled, onEdit, onDelete }: {
  row: ImportRow
  position: number
  duplicateOf?: number
  disabled: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const status = rowStatus(row, duplicateOf)
  const issues = rowIssues(row, duplicateOf)
  const { draft } = row
  const label = `question ${position}`

  return (
    <li className={cx('rounded-lg border bg-surface',
      status === 'Error' ? 'border-oxide/40' : status === 'Check' ? 'border-signal/60' : 'border-line')}>
      <div className="flex items-start gap-3 p-4">
        <span className="w-6 pt-0.5 font-mono text-meta text-muted tnum">{position}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={chips[status].tone} icon={chips[status].icon}>{status}</Chip>
            <span className="text-meta text-muted">{questionTypeLabels[draft.type]} · {draft.pointsText} pt</span>
          </div>
          <p className={cx('mt-1.5 whitespace-pre-line text-body wrap-anywhere', !draft.text.trim() && 'italic text-muted')}>
            {draft.text.trim() || 'No question text'}
          </p>
          {draft.type === 'short' ? (
            draft.referenceAnswer.trim() && <p className="mt-2 text-meta text-muted wrap-anywhere">Reference: {draft.referenceAnswer}</p>
          ) : (
            <ul className="mt-2 grid gap-1 sm:grid-cols-2">
              {draft.options.map((option, index) => {
                const correct = draft.correctOptionIds.includes(option.id)
                return (
                  <li key={option.id} className={cx('flex min-w-0 items-center gap-2 text-body', correct ? 'font-medium text-leaf' : 'text-ink-2')}>
                    <span className="w-4 font-mono text-meta">{letter(index)}</span>
                    <span className="wrap-anywhere">{option.text || '(empty)'}</span>
                    {correct && <Icon name="check" size={14} label="Correct" />}
                  </li>
                )
              })}
            </ul>
          )}
          {issues.length > 0 && (
            <ul className={cx('mt-2 space-y-0.5 text-meta', status === 'Error' ? 'text-oxide' : 'text-signal-ink')}>
              {issues.map((issue) => (
                <li key={issue} className="flex items-start gap-1.5"><Icon name="info" size={13} className="mt-0.5 shrink-0" />{issue}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex items-center">
          <IconButton icon="edit" label={`Edit ${label}`} disabled={disabled} onClick={onEdit} />
          <IconButton icon="trash" label={`Delete ${label}`} tone="danger" disabled={disabled} onClick={onDelete} />
        </div>
      </div>
    </li>
  )
}
