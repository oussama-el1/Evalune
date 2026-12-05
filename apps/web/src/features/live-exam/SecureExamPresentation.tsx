import { useId, type ReactNode } from 'react'
import { Button, EvaluneMark, Icon, Spinner, cx, type IconName } from '@evalune/ui'
import type { AnswerSaveStatus } from './answer-autosave'

export function SecureExamHeader({ title, studentName, remaining, lowTime, saveStatus, onRetrySave }: {
  title: string
  studentName?: string
  remaining: string | null
  lowTime: boolean
  saveStatus: AnswerSaveStatus | null
  onRetrySave: () => void
}) {
  return (
    <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface px-4 py-2 sm:px-6">
      <div className="flex min-w-0 flex-1 basis-full items-center gap-4 sm:basis-auto">
        <EvaluneMark size={22} className="shrink-0" />
        <div className="min-w-0">
          <h1 className="truncate text-[14px] font-semibold">{title}</h1>
          {studentName && <p className="truncate text-[12px] text-muted">{studentName}</p>}
        </div>
      </div>
      <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2 sm:gap-5">
        {saveStatus && <span role="status" aria-live="polite" className={cx('flex items-center gap-1.5 text-meta',
          saveStatus.state === 'saved' ? 'text-leaf' :
            ['unable', 'reconcile', 'invalid'].includes(saveStatus.state) ? 'text-oxide' : 'text-muted')}>
          {saveStatus.state === 'saving' ? <Spinner /> : <Icon name={saveStatus.state === 'saved' ? 'check' :
            ['unable', 'reconcile', 'invalid'].includes(saveStatus.state) ? 'alert' : 'clock'} size={14} />}
          {saveStatus.message}
          {saveStatus.retry && <Button size="sm" variant="tertiary" onClick={onRetrySave}>Retry</Button>}
        </span>}
        {remaining !== null && (
          <div role="timer" aria-label="Time remaining"
            className={cx('flex h-10 items-center gap-2 rounded-lg border px-3', lowTime ? 'border-oxide bg-oxide-100 text-oxide' : 'border-line')}>
            <Icon name="timer" size={16} />
            <span className="font-mono text-[17px] font-medium tabular-nums">{remaining}</span>
          </div>
        )}
        <Button variant="primary" disabled>Submit unavailable</Button>
      </div>
    </header>
  )
}

const tones = {
  neutral: 'bg-ocean-100 text-ocean',
  warning: 'bg-signal-100 text-signal-ink',
  error: 'bg-oxide-100 text-oxide',
  success: 'bg-leaf-100 text-leaf',
} as const

/** Centered exam state card. Questions are gated separately by the session. */
export function ExamStateCard({ title, icon, tone = 'neutral', children, actions, submitted = false, fullHeight = false }: {
  title: string
  icon: IconName
  tone?: keyof typeof tones
  children?: ReactNode
  actions?: ReactNode
  submitted?: boolean
  fullHeight?: boolean
}) {
  const titleId = useId()
  return (
    <div className={cx('grid place-items-center px-4 py-8 sm:p-6', submitted || fullHeight ? 'min-h-[100dvh]' : 'min-h-[calc(100dvh-4rem)]')}>
      <section aria-labelledby={titleId}
        className={cx('w-full rounded-xl border border-line bg-surface p-6 sm:p-8',
          submitted ? 'max-w-[520px]' : 'max-w-[480px] shadow-[0_24px_60px_-30px_rgba(23,27,26,.35)]')}>
        <span className={cx('flex size-12 items-center justify-center rounded-full', tones[tone])}>
          <Icon name={icon} size={22} />
        </span>
        <h2 id={titleId} className="mt-5 text-section font-semibold">{title}</h2>
        <div className="mt-2 space-y-2 text-[15px] text-ink-2">{children}</div>
        {actions && <div className="mt-6 flex flex-wrap gap-2">{actions}</div>}
      </section>
    </div>
  )
}

export function ExamQuestionSteps({ first, last, onPrevious, onNext }: {
  first: boolean; last: boolean; onPrevious: () => void; onNext: () => void
}) {
  const finalNote = useId()
  return (
    <div className="mt-8 max-w-[720px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button icon="chevronL" onClick={onPrevious} disabled={first}>Previous</Button>
        <Button variant="primary" iconRight="chevronR" onClick={onNext} disabled={last}
          aria-describedby={last ? finalNote : undefined}>Next</Button>
      </div>
      {last && <p id={finalNote} className="mt-3 text-right text-meta text-muted">Last question. Submission is unavailable.</p>}
    </div>
  )
}
