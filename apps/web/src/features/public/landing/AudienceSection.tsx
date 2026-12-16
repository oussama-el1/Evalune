import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { cx, Icon, type IconName } from '@evalune/ui'
import { useInView } from './motion'
import { Reveal, SectionHeading, SpotlightCard } from './parts'
import { CircleTick } from './pen'
import { Avatar, AvatarStack, people, type PersonKey } from './people'

/* "Made for both sides of the desk": what each side gets, and their exam week as a timetable. */

type Slot = { when: string; title: string; detail: string; crowd?: boolean }

type Audience = {
  key: string
  label: string
  icon: IconName
  person: PersonKey
  points: string[]
  next: { label: string; to: string }
  week: Slot[]
}

const audiences: Audience[] = [
  {
    key: 'teachers',
    label: 'For teachers',
    icon: 'grading',
    person: 'nadia',
    next: { label: 'Create an account and import your first exam', to: '/sign-up' },
    points: [
      'Import DOCX or CSV, then confirm every question before it is saved',
      'Remote windows, or on-site sessions with map area, school network and room code',
      'Live monitor with message, add time, lock and manual admission',
      'Suggested short-answer scores that you confirm or change',
      'Statistics per question, and PDF or CSV exports',
    ],
    week: [
      { when: 'Mon 10:00', title: 'Import', detail: 'Midterm.docx becomes 20 questions. Nadia checks each one before it is saved.' },
      { when: 'Mon 10:20', title: 'Publish', detail: 'On-site in Room B\u2011204, Thursday 09:00 to 10:30. 24 students invited.', crowd: true },
      { when: 'Thu 09:00', title: 'Monitor', detail: 'Progress and alerts for every student, live. She adds five minutes for one of them.' },
      { when: 'Thu 11:00', title: 'Grade', detail: 'Multiple choice is corrected from the key. AI suggests short-answer scores; she decides.' },
      { when: 'Fri 14:00', title: 'Publish results', detail: 'Students get a notification. Statistics per question are ready.' },
    ],
  },
  {
    key: 'students',
    label: 'For students',
    icon: 'user',
    person: 'amina',
    next: { label: 'Sign in to see your exams', to: '/sign-in' },
    points: [
      'Join from an invitation or an open link',
      'A system check before the exam, with plain instructions to fix issues',
      'Answers saved to the server as you go; reconnecting never resets the clock',
      'Your score for every question once your teacher publishes, and corrections if allowed',
      'Notifications for new exams, messages from the teacher and results',
    ],
    week: [
      { when: 'Tue 18:12', title: 'Invitation', detail: 'An email from Nadia R.: Networks final, Thursday 09:00 in Room B\u2011204.' },
      { when: 'Thu 08:52', title: 'System check', detail: 'Browser, fullscreen and location checks pass. She types the room code.' },
      { when: 'Thu 09:00', title: 'Exam', detail: 'Answers save as she types. The clock runs on the server, not on her laptop.', crowd: true },
      { when: 'Thu 10:24', title: 'Submitted', detail: 'She hands in early. Nothing is shown until the teacher publishes.' },
      { when: 'Fri 14:05', title: 'Results', detail: 'A notification, then her score for every question.' },
    ],
  },
]

export function AudienceSection() {
  const [selected, setSelected] = useState(0)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const id = useId()
  const audience = audiences[selected]

  // Arrow keys move between the tabs, as screen-reader users expect from a tab list.
  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    const next = (selected + (event.key === 'ArrowRight' ? 1 : -1) + audiences.length) % audiences.length
    setSelected(next)
    tabRefs.current[next]?.focus()
  }

  return (
    <section aria-labelledby="audience-title" className="py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-5">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading id="audience-title" exercise={3} note="Who it is for" title="Made for both sides of the desk." />

          <Reveal className="shrink-0">
            <div role="tablist" aria-label="Audience" onKeyDown={onKeyDown} className="relative inline-grid grid-cols-2 rounded-xl border border-ink/10 bg-surface p-1">
              <span
                aria-hidden="true"
                className="absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-lg bg-ever transition-transform duration-500 ease-[cubic-bezier(0.2,0.7,0.2,1)]"
                style={{ transform: `translateX(${selected * 100}%)` }}
              />
              {audiences.map((item, index) => (
                <button
                  key={item.key}
                  ref={(element) => { tabRefs.current[index] = element }}
                  type="button"
                  role="tab"
                  id={`${id}-${item.key}-tab`}
                  aria-selected={index === selected}
                  aria-controls={`${id}-panel`}
                  tabIndex={index === selected ? 0 : -1}
                  onClick={() => setSelected(index)}
                  className={cx(
                    'relative z-10 flex h-10 items-center justify-center gap-2 rounded-lg px-5 text-[14px] font-medium transition-colors duration-300',
                    index === selected ? 'text-white' : 'text-muted hover:text-ink',
                  )}
                >
                  <Icon name={item.icon} size={15} />
                  {item.label}
                </button>
              ))}
            </div>
          </Reveal>
        </div>

        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${audience.key}-tab`} className="mt-10 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <SpotlightCard className="flex flex-col p-7">
            <PersonHeader person={audience.person} />
            <ul key={audience.key} className="mt-6 space-y-3.5 border-t border-dashed border-ink/15 pt-6">
              {audience.points.map((point, index) => (
                <li key={point} className="lp-enter flex gap-3 text-[15px] leading-[1.55] text-ink" style={{ animationDelay: `${index * 60}ms` }}>
                  <Icon name="check" size={16} className="mt-[3px] shrink-0 text-jade" />
                  {point}
                </li>
              ))}
            </ul>
            <Link to={audience.next.to} className="group mt-auto inline-flex items-center gap-1.5 pt-7 text-[15px] font-medium text-ever hover:text-ever-700">
              {audience.next.label}
              <Icon name="chevronR" size={16} className="transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          </SpotlightCard>

          <SpotlightCard className="p-7">
            <p className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
              <span>{people[audience.person].short}'s exam week</span>
              <span className="hidden sm:inline">Networks final</span>
            </p>
            <Timetable key={audience.key} week={audience.week} />
          </SpotlightCard>
        </div>
      </div>
    </section>
  )
}

function PersonHeader({ person }: { person: PersonKey }) {
  return (
    <div key={person} className="lp-enter flex items-center gap-4">
      <Avatar person={person} size={56} />
      <div>
        <p className="text-[17px] font-semibold text-ink">{people[person].name}</p>
        <p className="text-[14px] text-muted">{people[person].role}</p>
      </div>
    </div>
  )
}

const TICK_STEP_MS = 450

/** The week as a timetable. When it comes into view, the red pen ticks each slot in turn. */
function Timetable({ week }: { week: Slot[] }) {
  const [ref, shown] = useInView<HTMLOListElement>({ once: true, rootMargin: '0px 0px -15% 0px' })

  return (
    <ol ref={ref} className="mt-5">
      {week.map((slot, index) => (
        <li
          key={slot.title}
          className="lp-enter grid grid-cols-[76px_32px_1fr] gap-x-3"
          style={{ animationDelay: `${index * 70}ms` }}
        >
          <span className="font-hand text-[21px] leading-[1.1] text-biro">{slot.when}</span>

          <span className="relative flex justify-center" aria-hidden="true">
            {index < week.length - 1 && <span className="absolute bottom-0 top-8 w-px border-l border-dashed border-ink/20" />}
            <span className="relative -mt-1 h-8 w-8 rounded-full border border-ink/20 bg-surface">
              {shown && <CircleTick delay={400 + index * TICK_STEP_MS} />}
            </span>
          </span>

          <div className={cx('pb-5', index === week.length - 1 && 'pb-0')}>
            <p className="text-[15px] font-medium text-ink">{slot.title}</p>
            <p className="mt-0.5 text-[14px] leading-[1.5] text-ink-2">{slot.detail}</p>
            {slot.crowd && (
              <div className="mt-2 flex items-center gap-2">
                <AvatarStack persons={['amina', 'yanis', 'leo', 'omar', 'sami']} extra={19} size={24} />
                <span className="text-[12px] text-muted">24 students</span>
              </div>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
