import type { ReactNode } from 'react'
import { cx, Icon } from '@evalune/ui'
import {
  classAverage,
  clockAt,
  CONFIRM_AT,
  DECISION_AT,
  docxLines,
  lineBeingRead,
  question,
  reasonSoFar,
  resultRows,
  SAVED_AT,
  studentAnswer,
  suggestion,
  SUGGESTION_AT,
  totalWith,
  typedLength,
} from './journey-script'
import { Pill } from './parts'
import { Pen, PenWriting } from './pen'
import { Avatar, people } from './people'

/*
 * The four screens of the hero demo. Each receives `u`, the time since its stage started, and
 * shows what the real app shows at that moment.
 */

function MonoLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx('font-mono text-[11px] uppercase tracking-[0.12em] text-muted', className)}>{children}</p>
}

function PersonLine({ person, detail }: { person: 'amina' | 'nadia'; detail: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <Avatar person={person} size={30} />
      <div className="leading-tight">
        <p className="text-[13px] font-medium text-ink">{people[person].short}</p>
        <p className="text-[12px] text-muted">{detail}</p>
      </div>
    </div>
  )
}

/* 1. Import */

/** The line being read gets a green bar; lines already read keep a faint one. */
function lineLook(reading: number, line: number) {
  if (reading === line) return 'border-jade bg-jade/[0.05] text-ink'
  if (reading > line) return 'border-jade/35 text-ink-2'
  return 'border-transparent'
}

export function ImportStage({ u }: { u: number }) {
  const reading = lineBeingRead(u)
  const read = (line: number) => reading > line

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="rounded-lg border border-ink/10 bg-[#FDFDFC] p-4 shadow-[0_1px_0_rgb(16_40_33/0.04)]">
        <p className="flex items-center gap-2 text-[12px] text-muted">
          <Icon name="file" size={14} className="text-ocean" />
          Midterm.docx
        </p>
        <div className="mt-3 space-y-1.5 text-[13px] leading-[1.55] text-ink sm:text-[14px]">
          {docxLines.map((line, index) => (
            <p
              key={line}
              className={cx(
                'border-l-2 py-0.5 pl-2.5 transition-colors duration-300',
                lineLook(reading, index),
              )}
            >
              {line}
            </p>
          ))}
        </div>
      </div>

      <div className="flex justify-center text-muted" aria-hidden="true">
        <Icon name="chevronD" size={16} />
      </div>

      <div className="flex-1 rounded-lg border border-ink/10 bg-surface p-4">
        <MonoLabel>What Evalune reads</MonoLabel>
        <p className={cx('mt-2 text-[15px] font-medium text-ink transition-opacity duration-500', read(0) ? 'opacity-100' : 'opacity-0')}>
          {question.text}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {read(0) && <Pill className="lp-enter">3 points</Pill>}
          {read(1) && <Pill tone="ocean" className="lp-enter">Short answer</Pill>}
          {read(2) && <Pill tone="jade" className="lp-enter"><Icon name="check" size={12} />Reference answer</Pill>}
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-dashed border-ink/15 pt-3">
          {u >= SAVED_AT ? (
            <p className="lp-enter flex items-center gap-2 text-[13px] text-jade">
              <Icon name="check" size={14} />
              Confirmed and saved
            </p>
          ) : (
            <p className="text-[13px] text-muted">Check the question, then confirm.</p>
          )}
          <span
            className={cx(
              'rounded-md px-3 py-1.5 text-[13px] font-medium transition-all duration-200',
              u >= CONFIRM_AT ? 'scale-95 bg-ever-700 text-white' : read(2) ? 'bg-ever text-white' : 'bg-ink/[0.06] text-muted',
            )}
          >
            Confirm
          </span>
        </div>
      </div>
    </div>
  )
}

/* 2. Exam */

export function ExamStage({ u }: { u: number }) {
  const typed = typedLength(u)
  const typing = typed > 0 && typed < studentAnswer.length
  const done = typed === studentAnswer.length

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-3">
        <PersonLine person="amina" detail="Networks final" />
        <div className="flex items-center gap-2">
          <Pill tone="jade" className="hidden sm:inline-flex"><Icon name="fullscreen" size={12} />Fullscreen</Pill>
          <span className="rounded-md bg-ink px-2.5 py-1 font-mono text-[13px] text-canvas tnum" title="Time left, kept by the server">
            {clockAt(u)}
          </span>
        </div>
      </div>

      <div className="mt-5 flex gap-1" aria-hidden="true">
        {Array.from({ length: question.of }, (_, index) => (
          <span
            key={index}
            className={cx(
              'h-1 flex-1 rounded-full',
              index < 2 || (index === 2 && done) ? 'bg-jade' : index === 2 ? 'bg-ink/40' : 'bg-ink/10',
            )}
          />
        ))}
      </div>

      <MonoLabel className="mt-5">Question {question.number} of {question.of} · {question.points} points</MonoLabel>
      <p className="mt-2 text-[17px] font-medium leading-snug text-ink">{question.text}</p>

      <div className="mt-4 h-[120px] rounded-lg border border-ink/15 bg-surface p-3.5 text-[14.5px] leading-[1.6] text-ink">
        <span className={cx(typing && 'lp-caret')}>{studentAnswer.slice(0, typed)}</span>
      </div>

      <p className={cx('mt-3 flex items-center gap-2 text-[13px]', done ? 'text-jade' : 'text-muted')}>
        <span className={cx('h-1.5 w-1.5 rounded-full', done ? 'bg-jade' : typing ? 'bg-honey' : 'bg-ink/25')} />
        {done ? 'Saved on the server' : typing ? 'Saving…' : 'Answers save as you type'}
      </p>

      <div className="mt-auto flex items-center justify-between border-t border-dashed border-ink/15 pt-3.5">
        <span className="rounded-md border border-ink/15 bg-surface px-3 py-1.5 text-[13px] text-ink-2">Previous</span>
        <span className="font-mono text-[12px] text-muted">{done ? 3 : 2} of {question.of} answered</span>
        <span className={cx('rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors duration-300', done ? 'bg-ever text-white' : 'border border-ink/15 bg-surface text-ink-2')}>Next</span>
      </div>
    </div>
  )
}

/* 3. Grading: the visitor can take the pen. */

export function GradingStage({ u, decided, onChoose }: { u: number; decided: number | null; onChoose: (score: number) => void }) {
  const showSuggestion = u >= SUGGESTION_AT
  const changed = decided !== null && decided !== suggestion.score

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-3">
        <PersonLine person="nadia" detail="Grading · Question 3" />
        <span className="font-mono text-[12px] text-muted">{question.points} points</span>
      </div>

      <div className="mt-4 rounded-lg border border-ink/10 bg-ink/[0.025] p-3.5">
        <p className="flex items-center gap-2 text-[12px] text-muted">
          <Avatar person="amina" size={18} className="ring-0" />
          {people.amina.short} answered
        </p>
        <p className="mt-1.5 text-[14px] leading-[1.55] text-ink">{studentAnswer}</p>
      </div>

      <div className={cx('mt-3 rounded-lg border border-jade/25 bg-jade/[0.05] p-3.5 transition-opacity duration-500', showSuggestion ? 'opacity-100' : 'opacity-0')}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-medium text-jade">AI suggests {suggestion.score} / {question.points}</span>
          <Pill tone="honey">Confidence: {suggestion.confidence.toLowerCase()}</Pill>
        </div>
        <p className="mt-1.5 min-h-[42px] text-[13.5px] leading-[1.55] text-ink-2">{reasonSoFar(u)}</p>
      </div>

      <div className="mt-auto flex items-end justify-between gap-4 pt-4">
        <div>
          <MonoLabel>Teacher's score</MonoLabel>
          <div className="mt-2 flex gap-1.5" role="group" aria-label="Score for question 3">
            {[0, 1, 2, 3].map((score) => (
              <button
                key={score}
                type="button"
                onClick={() => onChoose(score)}
                aria-pressed={decided === score}
                className={cx(
                  'lp-pen-cursor h-9 w-9 rounded-md border font-mono text-[14px] transition-colors',
                  decided === score ? 'border-oxide bg-oxide/10 text-oxide' : 'border-ink/15 bg-surface text-ink hover:border-oxide/60',
                )}
              >
                {score}
              </button>
            ))}
          </div>
        </div>

        <div className="flex min-h-[56px] flex-col items-end justify-end">
          {decided !== null ? (
            <>
              <PenWriting key={decided} className="-rotate-6 text-[46px] font-semibold">{decided}/{question.points}</PenWriting>
              <p className="lp-enter mt-1 text-right text-[12px] text-muted">
                {changed ? 'Changed by the teacher' : 'Confirmed by the teacher'}
              </p>
            </>
          ) : (
            <p className="max-w-[150px] text-right text-[12px] leading-snug text-muted">
              {u >= DECISION_AT - 1200 ? 'Pick a score: you have the pen.' : ''}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

/* 4. Results */

export function ResultsStage({ u, questionThree }: { u: number; questionThree: number }) {
  const total = totalWith(questionThree)
  const rows = [
    resultRows[0],
    resultRows[1],
    { label: 'Q3 · Short answer', score: questionThree, out: question.points },
    resultRows[2],
  ]

  return (
    <div className="flex h-full flex-col">
      <div className={cx('flex items-center gap-3 rounded-lg border border-ink/10 bg-surface px-3.5 py-2.5 shadow-sm transition-all duration-500', u >= 300 ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0')}>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-jade/10 text-jade"><Icon name="bell" size={15} /></span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[13px] font-medium text-ink">Results published: Networks final</p>
          <p className="text-[12px] text-muted">From {people.nadia.short} · just now</p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-4">
        <PersonLine person="amina" detail="Your result" />
        <p className="flex items-baseline gap-1.5 pr-1">
          <Pen mark="circle" delay={900}>
            <PenWriting delay={150} className="px-1.5 text-[50px] font-bold">{total}</PenWriting>
          </Pen>
          <PenWriting delay={550} className="text-[28px] font-semibold">/20</PenWriting>
        </p>
      </div>

      <ul className="mt-5 divide-y divide-dashed divide-ink/15 border-y border-dashed border-ink/15">
        {rows.map((row, index) => (
          <li
            key={row.label}
            className={cx('lp-enter flex items-center justify-between py-2.5 text-[14px]', index === 2 && 'text-ink')}
            style={{ animationDelay: `${400 + index * 120}ms` }}
          >
            <span className={index === 2 ? 'font-medium' : 'text-ink-2'}>{row.label}</span>
            <span className={cx('font-mono tnum', row.score === row.out ? 'text-jade' : row.score === 0 ? 'text-oxide' : 'text-ink')}>
              {row.score} / {row.out}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-auto pt-3 text-[13px] text-muted">Class average {classAverage} / 20</p>
    </div>
  )
}
