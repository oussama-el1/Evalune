import type { ReactNode } from 'react'
import { cx, Icon, type IconName } from '@evalune/ui'
import { useSceneFrames } from './motion'
import { Pill, Reveal, SectionHeading, SpotlightCard } from './parts'
import { DrawnTick, Pen, PenWriting } from './pen'
import { Avatar, AvatarStack } from './people'

export function FeatureGrid() {
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-5">
        <SectionHeading
          id="features-title"
          exercise={2}
          note="Exam day"
          title={<>Everything the room needs, <Pen mark="underline">live.</Pen></>}
          body="The teacher sees every student as it happens, and students get an exam that never loses their work."
        />

        <div className="mt-16 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Reveal className="lg:col-span-2"><MonitorCard /></Reveal>
          <Reveal delay={90}><AutosaveCard /></Reveal>
          <Reveal><ShuffleCard /></Reveal>
          <Reveal delay={90} className="lg:col-span-2"><IntegrityCard /></Reveal>
          <Reveal><SmallCard icon="key" title="Google, 42 or email">Sign in with a password, Google or a 42 account, and link them on your profile.</SmallCard></Reveal>
          <Reveal delay={90}><SmallCard icon="bell" title="Live notifications">Published exams, messages and results reach every open tab at once.</SmallCard></Reveal>
          <Reveal delay={180}><SmallCard icon="org" title="Schools and teams">A school or a training company gets its own organization, with an owner, members and invitations.</SmallCard></Reveal>
        </div>
      </div>
    </section>
  )
}

function CardText({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-[19px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>
      <p className="mt-2 text-[15px] leading-[1.6] text-ink-2">{children}</p>
    </div>
  )
}

type Status = 'In progress' | 'Disconnected' | 'Locked' | 'Submitted'

const statusTone: Record<Status, 'jade' | 'honey' | 'oxide' | 'ocean'> = {
  'In progress': 'jade',
  Disconnected: 'honey',
  Locked: 'oxide',
  Submitted: 'ocean',
}

/** One row per student; each frame moves the room forward a little. */
const monitorFrames: { name: string; status: Status; answered: number; alerts: number }[][] = [
  [
    { name: 'Amina B.', status: 'In progress', answered: 9, alerts: 0 },
    { name: 'Yanis K.', status: 'In progress', answered: 12, alerts: 1 },
    { name: 'Léa M.', status: 'In progress', answered: 6, alerts: 0 },
    { name: 'Omar T.', status: 'In progress', answered: 14, alerts: 0 },
  ],
  [
    { name: 'Amina B.', status: 'In progress', answered: 11, alerts: 0 },
    { name: 'Yanis K.', status: 'In progress', answered: 13, alerts: 2 },
    { name: 'Léa M.', status: 'Disconnected', answered: 6, alerts: 0 },
    { name: 'Omar T.', status: 'In progress', answered: 17, alerts: 0 },
  ],
  [
    { name: 'Amina B.', status: 'In progress', answered: 13, alerts: 0 },
    { name: 'Yanis K.', status: 'Locked', answered: 13, alerts: 3 },
    { name: 'Léa M.', status: 'In progress', answered: 8, alerts: 0 },
    { name: 'Omar T.', status: 'Submitted', answered: 20, alerts: 0 },
  ],
]

function MonitorCard() {
  const { ref, frame } = useSceneFrames<HTMLDivElement>(monitorFrames.length, 1800)
  const rows = monitorFrames[frame]

  return (
    <SpotlightCard className="h-full p-7">
      <CardText title="Live monitor">
        Status, progress, time left and alerts for every student, updated live. Message one student or all, add time,
        lock, unlock or submit for them.
      </CardText>
      <div ref={ref} aria-hidden="true" className="mt-7 overflow-x-auto rounded-xl border border-ink/10 bg-canvas/60">
        <div className="min-w-[480px]">
          <div className="grid grid-cols-[1.4fr_1fr_1fr_0.6fr] gap-3 border-b border-ink/[0.06] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
            <span>Student</span><span>Status</span><span>Answered</span><span>Alerts</span>
          </div>
          {rows.map((row) => (
            <div key={row.name} className="grid grid-cols-[1.4fr_1fr_1fr_0.6fr] items-center gap-3 border-b border-ink/[0.04] px-4 py-2.5 last:border-b-0">
              <span className="flex items-center gap-2.5 text-[13px] text-ink">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink/10 text-[10px] font-semibold">{row.name.slice(0, 1)}</span>
                {row.name}
              </span>
              <span><Pill tone={statusTone[row.status]}>{row.status}</Pill></span>
              <span className="flex items-center gap-2">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/10">
                  <span className="block h-full rounded-full bg-jade transition-[width] duration-700" style={{ width: `${(row.answered / 20) * 100}%` }} />
                </span>
                <span className="w-10 font-mono text-[11px] text-muted">{row.answered}/20</span>
              </span>
              <span className={cx('font-mono text-[13px]', row.alerts ? 'text-oxide' : 'text-muted')}>{row.alerts}</span>
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="mt-4 flex flex-wrap gap-2">
        {['Message all', 'Add time', 'Lock', 'Force-submit', 'End exam'].map((action) => <Pill key={action}>{action}</Pill>)}
      </div>
    </SpotlightCard>
  )
}

function AutosaveCard() {
  const { ref, frame } = useSceneFrames<HTMLDivElement>(4, 1400)
  const offline = frame === 1
  const resending = frame === 2

  return (
    <SpotlightCard className="h-full p-7">
      <CardText title="Never lose an answer">
        Every answer goes to the server as it changes. If the connection drops, the page keeps it and sends it again.
      </CardText>
      <div ref={ref} aria-hidden="true" className="mt-7 rounded-xl border border-ink/10 bg-canvas/60 p-5">
        <div className="flex items-center gap-3">
          <span className={cx('flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-500', offline ? 'bg-honey/15 text-honey' : 'bg-jade/15 text-jade')}>
            <Icon name={offline ? 'wifiOff' : 'wifi'} size={18} />
          </span>
          <div className="text-[13px]">
            <p className="font-medium text-ink">{offline ? 'Connection lost' : resending ? 'Reconnected' : 'Connected'}</p>
            <p className="text-muted">{offline ? '2 answers waiting on this page' : resending ? 'Sending 2 answers…' : 'All answers saved'}</p>
          </div>
        </div>
        <div className="mt-5 flex items-center justify-between rounded-lg bg-ink/[0.04] px-3 py-2 font-mono text-[12px]">
          <span className="text-muted">Time left</span>
          <span className="text-ink">00:24:{String(51 - frame).padStart(2, '0')}</span>
        </div>
        <p className="mt-3 text-[12px] text-muted">The clock keeps running on the server, so reconnecting never resets it.</p>
      </div>
    </SpotlightCard>
  )
}

const pool = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5']
const orders = [[0, 1, 2, 3, 4], [3, 0, 4, 1, 2], [2, 4, 0, 3, 1]]

function ShuffleCard() {
  const { ref, frame } = useSceneFrames<HTMLDivElement>(orders.length, 1700)

  return (
    <SpotlightCard className="flex h-full flex-col p-7">
      <CardText title="A different exam for each student">
        With a question pool and a shuffled order, two neighbours rarely see the same page.
      </CardText>
      <div ref={ref} aria-hidden="true" className="mt-6 grid flex-1 grid-cols-2 gap-3">
        {['Student A', 'Student B'].map((student, column) => {
          const order = orders[(frame + column) % orders.length]
          return (
            <div key={student} className="rounded-xl border border-ink/10 bg-canvas/60 p-3">
              <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">{student}</p>
              <div className="relative h-[190px]">
                {pool.map((label, index) => (
                  <span
                    key={label}
                    className="absolute inset-x-0 flex h-8 items-center rounded-md bg-ink/[0.06] px-2 font-mono text-[12px] text-ink transition-transform duration-700 ease-[cubic-bezier(0.2,0.7,0.2,1)]"
                    style={{ transform: `translateY(${order.indexOf(index) * 38}px)` }}
                  >
                    {label}
                  </span>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </SpotlightCard>
  )
}

/*
 * The integrity report: the events arrive on Yanis's timeline, then the teacher picks a decision
 * and writes the comment a penalty requires.
 */
const evidence = [
  { time: '09:00', text: 'Location check passed', dot: 'bg-jade', alert: false },
  { time: '09:12', text: 'Tab hidden for 6 s', dot: 'bg-oxide', alert: true },
  { time: '09:27', text: 'Paste blocked', dot: 'bg-honey', alert: true },
  { time: '10:35', text: 'Q4 similar to Omar T.\u2019s answer', dot: 'bg-ocean', alert: true, similar: true },
]

const decisions = ['Accept', 'Deduct points', 'Cancel attempt']
const CHOSEN = 1
const DECIDED_AT = 5
const SAVED_AT = 6

function IntegrityCard() {
  const { ref, frame } = useSceneFrames<HTMLDivElement>(8, 1000)
  const alerts = evidence.filter((item, index) => item.alert && frame > index).length

  return (
    <SpotlightCard className="flex h-full flex-col p-7">
      <CardText title="Evidence, not verdicts">
        Alerts are signals for review, never proof. Events, location checks and similar answers sit in one report,
        and the teacher decides whether an attempt stands.
      </CardText>

      <div ref={ref} aria-hidden="true" className="mt-6 grid flex-1 grid-cols-1 overflow-hidden rounded-xl border border-ink/10 bg-canvas/60 md:grid-cols-[1.15fr_0.85fr]">
        <div className="min-w-0 p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2.5">
              <Avatar person="yanis" size={28} className="ring-0" />
              <span className="text-[13px] font-medium text-ink">Yanis K. · Integrity report</span>
            </span>
            <Pill tone={alerts ? 'oxide' : 'muted'}>{alerts} alerts</Pill>
          </div>
          <ol className="mt-4 space-y-3 border-l border-dashed border-ink/20 pl-4">
            {evidence.map((item, index) => (
              <li key={item.text} className={cx('relative flex min-h-7 flex-wrap items-center gap-y-1 text-[13px] transition-opacity duration-300', frame > index ? 'opacity-100' : 'opacity-0')}>
                <span className={cx('absolute -left-[20.5px] h-2 w-2 rounded-full', item.dot)} />
                <span className="mr-2.5 font-mono text-muted">{item.time}</span>
                <span className="text-ink">{item.text}</span>
                {item.similar && <span className="ml-2"><AvatarStack persons={['yanis', 'omar']} size={20} /></span>}
              </li>
            ))}
          </ol>
        </div>

        <div className="min-w-0 border-t border-dashed border-ink/15 p-4 md:border-l md:border-t-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">Teacher's decision</p>
          <div className="mt-3 space-y-1.5">
            {decisions.map((decision, index) => {
              const chosen = frame >= DECIDED_AT && index === CHOSEN
              return (
                <span
                  key={decision}
                  className={cx(
                    'relative flex h-8 items-center rounded-lg border px-3 text-[13px] transition-colors duration-300',
                    chosen ? 'border-oxide/50 bg-oxide/[0.06] text-oxide' : 'border-ink/15 bg-surface text-ink',
                  )}
                >
                  {decision}
                  {chosen && <DrawnTick className="absolute -top-1.5 right-2 h-6 w-7" />}
                </span>
              )
            })}
          </div>
          <div className="mt-3 flex h-[46px] items-center rounded-lg border border-ink/10 bg-surface px-3">
            {frame >= DECIDED_AT ? (
              <PenWriting delay={300} className="text-[21px]">Pasted text in Q4: minus 2</PenWriting>
            ) : (
              <span className="text-[12px] text-muted">Comment (required for a penalty)</span>
            )}
          </div>
          <p className={cx('mt-2.5 flex items-center gap-1.5 text-[12px] text-jade transition-opacity duration-300', frame >= SAVED_AT ? 'opacity-100' : 'opacity-0')}>
            <Icon name="check" size={13} />
            Saved. Yanis gets a review update.
          </p>
        </div>
      </div>
    </SpotlightCard>
  )
}

function SmallCard({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <SpotlightCard className="h-full p-7">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-jade/10 text-jade"><Icon name={icon} size={18} /></span>
      <div className="mt-5"><CardText title={title}>{children}</CardText></div>
    </SpotlightCard>
  )
}
