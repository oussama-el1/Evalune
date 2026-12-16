import { cx, Icon } from '@evalune/ui'
import { useSceneFrames } from './motion'
import { Pill, SceneWindow } from './parts'
import { Avatar, people, type PersonKey } from './people'

/*
 * The small animated product scenes of "How it works". They are pictures: hidden from screen
 * readers, which read the step text next to them instead. Each one loops while on screen.
 */

const importedQuestions = [
  { text: 'Which organelle makes most of the ATP?', type: 'QCM · one answer', points: '1 pt' },
  { text: 'Pick every protocol that uses TCP.', type: 'QCM · several answers', points: '2 pts' },
  { text: 'Explain what osmosis is.', type: 'Short answer', points: '3 pts' },
]

export function ImportScene() {
  const { ref, frame } = useSceneFrames<HTMLDivElement>(6, 800)

  return (
    <div ref={ref} aria-hidden="true" className="grid gap-4 sm:grid-cols-[0.8fr_1.2fr]">
      <div className="relative overflow-hidden rounded-2xl border border-ink/10 bg-ink/[0.03] p-5">
        <div className="flex items-center gap-2 text-[13px] font-medium text-ink">
          <Icon name="file" size={16} className="text-ocean" /> Midterm.docx
        </div>
        <div className="mt-5 space-y-2.5">
          {[90, 70, 82, 40, 76, 64, 88, 52].map((width, index) => (
            <div key={index} className="h-2 rounded-full bg-ink/10" style={{ width: `${width}%` }} />
          ))}
        </div>
        <div className="lp-scan" />
      </div>

      <div className="space-y-2.5">
        {importedQuestions.map((question, index) => (
          <div
            key={question.text}
            className={cx(
              'rounded-xl border border-ink/10 bg-ink/[0.03] p-3.5 transition-[opacity,transform] duration-500',
              frame > index ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
            )}
          >
            <p className="text-[13px] text-ink">{index + 1}. {question.text}</p>
            <div className="mt-2 flex gap-2"><Pill tone="ocean">{question.type}</Pill><Pill>{question.points}</Pill></div>
          </div>
        ))}
        <div className={cx('flex items-center gap-2 text-[13px] text-jade transition-opacity duration-500', frame >= 4 ? 'opacity-100' : 'opacity-0')}>
          <Icon name="check" size={16} /> 3 questions ready for the teacher to check
        </div>
      </div>
    </div>
  )
}

/*
 * Invitations go to email addresses. The teacher sees who opened the link, and once a student joins,
 * their name and photo replace the address. Léa has not opened hers yet.
 */
type Invitee = { email: string; person?: PersonKey; opensAt?: number; joinsAt?: number }

const invitees: Invitee[] = [
  { email: 'amina.b@school.edu', person: 'amina', opensAt: 2, joinsAt: 3 },
  { email: 'yanis.k@school.edu', person: 'yanis', opensAt: 3, joinsAt: 5 },
  { email: 'lea.m@school.edu' },
  { email: 'omar.t@school.edu', person: 'omar', opensAt: 5, joinsAt: 6 },
]

function inviteStatus(invitee: Invitee, frame: number) {
  if (invitee.joinsAt !== undefined && frame >= invitee.joinsAt) return 'joined'
  if (invitee.opensAt !== undefined && frame >= invitee.opensAt) return 'opened'
  return 'invited'
}

const statusPills = {
  invited: { tone: 'muted', label: 'Invited' },
  opened: { tone: 'honey', label: 'Opened the link' },
  joined: { tone: 'jade', label: 'Joined' },
} as const

export function InviteScene() {
  const { ref, frame } = useSceneFrames<HTMLDivElement>(9, 800)
  const joined = invitees.filter((invitee) => inviteStatus(invitee, frame) === 'joined').length

  return (
    <div ref={ref} aria-hidden="true">
      <SceneWindow title="Invitations · Networks final">
        <div className="p-5">
          <div className="flex items-center gap-3 rounded-xl border border-jade/25 bg-jade/[0.06] p-3">
            <Icon name="link" size={16} className="text-jade" />
            <span className="flex-1 truncate font-mono text-[13px] text-ink">evalune.me/exam/K7Q2MX</span>
            <Pill tone={frame >= 1 ? 'jade' : 'muted'}>{frame >= 1 ? 'Copied' : 'Copy'}</Pill>
          </div>

          <ul className="mt-4 divide-y divide-dashed divide-ink/10">
            {invitees.map((invitee) => (
              <InviteRow key={invitee.email} invitee={invitee} status={inviteStatus(invitee, frame)} />
            ))}
          </ul>

          <p className="mt-3 flex items-center justify-between border-t border-ink/10 pt-3 text-[12px] text-muted">
            <span>4 invited by email</span>
            <span className="tnum">{joined} joined</span>
          </p>
        </div>
      </SceneWindow>
    </div>
  )
}

function InviteRow({ invitee, status }: { invitee: Invitee; status: keyof typeof statusPills }) {
  const person = status === 'joined' && invitee.person ? people[invitee.person] : null
  const pill = statusPills[status]

  return (
    <li className="flex h-[58px] items-center gap-3">
      {person && invitee.person ? (
        <Avatar key="photo" person={invitee.person} size={34} className="lp-enter ring-0" />
      ) : (
        <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full border border-dashed border-ink/25 text-muted">
          <Icon name="send" size={13} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        {person ? (
          <span key="joined" className="lp-enter block">
            <span className="block text-[14px] font-medium leading-tight text-ink">{person.name}</span>
            <span className="block truncate font-mono text-[11px] text-muted">{invitee.email}</span>
          </span>
        ) : (
          <span className="block truncate font-mono text-[13px] text-ink-2">{invitee.email}</span>
        )}
      </span>
      <Pill tone={pill.tone}>{pill.label}</Pill>
    </li>
  )
}

/*
 * On-site check: the teacher circled the exam building on the map. Amina's phone is inside the
 * circle, Sami's is 1.2 km away. Evalune keeps the result and the distance, never the position.
 */
const LOCATION_FRAMES = 7

export function LocationScene() {
  const { ref, frame } = useSceneFrames<HTMLDivElement>(LOCATION_FRAMES, 900)

  return (
    <div ref={ref} aria-hidden="true">
      <SceneWindow title="On-site check · Room B‑204">
        <div className="grid gap-4 p-4 sm:grid-cols-[1.25fr_1fr]">
          <CampusMap frame={frame} />

          <div className="flex flex-col">
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">What Evalune keeps</p>
            <ul className="mt-3 space-y-2.5">
              <KeptRow person="amina" shown={frame >= 3} passed detail="Inside the area" />
              <KeptRow person="sami" shown={frame >= 5} passed={false} detail="1.2 km away" />
            </ul>
            <p className="mt-3 flex items-start gap-2 text-[12px] leading-snug text-muted">
              <Icon name="eyeOff" size={14} className="mt-px shrink-0" />
              Never the exact position.
            </p>
            <div className="mt-auto border-t border-dashed border-ink/15 pt-3">
              <p className="text-[12px] text-muted">Other ways to prove the room</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Pill><Icon name="wifi" size={12} />School network</Pill>
                <Pill><Icon name="projector" size={12} />Room code</Pill>
              </div>
            </div>
          </div>
        </div>
      </SceneWindow>
    </div>
  )
}

function KeptRow({ person, shown, passed, detail }: { person: PersonKey; shown: boolean; passed: boolean; detail: string }) {
  if (!shown) {
    return <li className="h-[54px] rounded-lg border border-dashed border-ink/15" />
  }
  return (
    <li className="lp-enter flex h-[54px] items-center gap-2.5 rounded-lg border border-ink/10 bg-surface px-2.5">
      <Avatar person={person} size={30} className="ring-0" />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block text-[13px] font-medium text-ink">{people[person].short}</span>
        <span className="block text-[12px] text-muted">{detail}</span>
      </span>
      <Pill tone={passed ? 'jade' : 'oxide'}>{passed ? 'Passed' : 'Not passed'}</Pill>
    </li>
  )
}

/* A simple street plan, 400 × 300. Pins are placed in percent of that box. */
const AREA_PATH = 'M262 72C222 46 144 52 122 94c-20 40 14 92 78 98 60 6 104-24 100-62-3-30-40-52-92-54'

function CampusMap({ frame }: { frame: number }) {
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-ink/10 bg-[#EEF2EF]">
      <svg viewBox="0 0 400 300" className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
        <g fill="none" stroke="#FFFFFF" strokeLinecap="round">
          <path d="M-10 40H410" strokeWidth="14" />
          <path d="M70 -10V310" strokeWidth="12" />
          <path d="M330 -10V310" strokeWidth="10" />
          <path d="M-10 262L410 214" strokeWidth="14" />
        </g>
        <rect x="88" y="232" width="130" height="58" rx="10" fill="rgb(10 127 96 / 0.12)" />
        <g fill="#DCE3DE">
          <rect x="12" y="62" width="44" height="60" rx="3" />
          <rect x="12" y="140" width="44" height="70" rx="3" />
          <rect x="92" y="58" width="54" height="30" rx="3" />
          <rect x="250" y="56" width="62" height="26" rx="3" />
          <rect x="96" y="166" width="40" height="44" rx="3" />
          <rect x="346" y="58" width="44" height="70" rx="3" />
          <rect x="346" y="146" width="44" height="50" rx="3" />
          <rect x="250" y="160" width="58" height="34" rx="3" />
        </g>
        <rect x="168" y="100" width="66" height="48" rx="4" fill="#FFFFFF" stroke="rgb(23 27 26 / 0.35)" />
        <text x="201" y="129" textAnchor="middle" fontSize="13" fontFamily="ui-monospace, monospace" fill="#171B1A">B-204</text>
        <path
          d={AREA_PATH}
          pathLength={1}
          className="lp-pen"
          data-shown={frame >= 1 || undefined}
          style={{ strokeWidth: 2.6 }}
        />
      </svg>

      <span
        className={cx('absolute whitespace-nowrap font-hand text-[19px] leading-none text-oxide transition-opacity duration-500', frame >= 1 ? 'opacity-100' : 'opacity-0')}
        style={{ left: '52%', top: '5%' }}
      >
        exam area · 150 m
      </span>

      {frame >= 2 && <MapPin person="amina" left="66%" top="60%" />}
      {frame >= 4 && (
        <>
          <span className="lp-enter absolute border-t border-dashed border-oxide/70" style={{ left: '72%', top: '70%', width: '9%', rotate: '28deg', transformOrigin: 'left' }} />
          <MapPin person="sami" left="85%" top="88%" />
          <span className="lp-enter absolute font-hand text-[19px] leading-none text-oxide" style={{ left: '58%', top: '80%' }}>1.2 km</span>
        </>
      )}
    </div>
  )
}

function MapPin({ person, left, top }: { person: PersonKey; left: string; top: string }) {
  return (
    <span className="lp-pin absolute flex -translate-x-1/2 -translate-y-full flex-col items-center" style={{ left, top }}>
      <span className="rounded-full bg-surface p-[2px] shadow-[0_4px_10px_rgb(16_40_33/0.25)]">
        <Avatar person={person} size={30} className="ring-0" />
      </span>
      <span className="-mt-[3px] h-0 w-0 border-x-[6px] border-t-[8px] border-x-transparent border-t-surface" />
    </span>
  )
}

const examEvents = [
  { icon: 'fullscreen', text: 'Fullscreen on, exam started', tone: 'jade', counted: false },
  { icon: 'copy', text: 'Copy blocked', tone: 'honey', counted: true },
  { icon: 'eyeOff', text: 'Tab hidden for 6 s', tone: 'oxide', counted: true },
  { icon: 'bell', text: 'Alerts on the live monitor', tone: 'ocean', counted: false },
] as const

export function SecureScene() {
  const { ref, frame } = useSceneFrames<HTMLDivElement>(6, 1000)
  const violations = examEvents.filter((event, index) => event.counted && frame >= index).length

  return (
    <div ref={ref} aria-hidden="true">
      <SceneWindow title="Secure exam · Strict">
        <div className="grid gap-0 sm:grid-cols-[1fr_1fr]">
          <div className="relative border-b border-ink/[0.06] p-5 sm:border-b-0 sm:border-r">
            <p className="font-mono text-[12px] text-muted">Question 7 of 20</p>
            <p className="mt-2 text-[14px] text-ink">Order the steps of the TCP handshake.</p>
            <div className="mt-4 space-y-2">
              {['SYN', 'SYN-ACK', 'ACK'].map((step) => (
                <div key={step} className="rounded-lg border border-ink/10 bg-ink/[0.03] px-3 py-2 font-mono text-[12px] text-ink/80">{step}</div>
              ))}
            </div>
            <p className="pointer-events-none absolute bottom-3 right-4 rotate-[-8deg] select-none text-[12px] font-semibold text-ink/[0.07]">Lina Haddad · 214087</p>
          </div>
          <div className="p-5">
            <p className="text-[12px] uppercase tracking-[0.12em] text-muted">Event log</p>
            <ul className="mt-3 space-y-2">
              {examEvents.map((event, index) => (
                <li
                  key={event.text}
                  className={cx('flex items-center gap-2.5 text-[13px] transition-[opacity,transform] duration-500', frame >= index ? 'opacity-100' : 'translate-x-2 opacity-0')}
                >
                  <Pill tone={event.tone} className="h-7 w-7 justify-center px-0"><Icon name={event.icon} size={13} /></Pill>
                  <span className="text-ink/90">{event.text}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between rounded-lg bg-ink/[0.04] px-3 py-2 text-[12px]">
              <span className="text-muted">Violations</span>
              <span className="font-mono text-ink">{violations} / 3 · lock after 3</span>
            </div>
          </div>
        </div>
      </SceneWindow>
    </div>
  )
}

const reasonWords = 'Explains water moving through a membrane but does not mention concentration.'.split(' ')
const HOLD_FRAMES = 10

export function GradingScene() {
  const { ref, frame } = useSceneFrames<HTMLDivElement>(reasonWords.length + HOLD_FRAMES, 160)
  const shownWords = Math.min(frame + 1, reasonWords.length)
  const streaming = shownWords < reasonWords.length
  const accepted = frame >= reasonWords.length + 4

  return (
    <div ref={ref} aria-hidden="true">
      <SceneWindow title="Grading · Short answers">
        <div className="p-5">
          <p className="font-mono text-[12px] text-muted">Q3 · Explain what osmosis is. · 3 pts</p>
          <p className="mt-3 rounded-xl border border-ink/10 bg-ink/[0.03] p-3.5 text-[13px] leading-relaxed text-ink/90">
            “Water goes through the cell membrane from one side to the other.”
          </p>
          <div className="mt-4 rounded-xl border border-jade/20 bg-jade/[0.05] p-4">
            <div className="flex items-center gap-2">
              <Pill tone="jade"><Icon name="grading" size={12} /> Suggested 2 / 3</Pill>
              <Pill tone="honey">Confidence: medium</Pill>
            </div>
            <p className={cx('mt-3 min-h-[40px] text-[13px] leading-relaxed text-ink/90', streaming && 'lp-caret')}>
              {reasonWords.slice(0, shownWords).join(' ')}
            </p>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <span className={cx('inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-colors duration-300', accepted ? 'bg-jade text-white' : 'border border-ink/15 text-ink')}>
              {accepted ? <><Icon name="check" size={14} /> Accepted by the teacher</> : 'Accept (A)'}
            </span>
            <span className="inline-flex h-8 items-center rounded-lg border border-ink/15 px-3 text-[13px] text-muted">Change score</span>
          </div>
        </div>
      </SceneWindow>
    </div>
  )
}

const distribution = [8, 18, 34, 62, 88, 70, 44, 22]

export function ResultsScene() {
  const { ref, frame } = useSceneFrames<HTMLDivElement>(4, 1300)
  const grown = frame >= 1
  const published = frame >= 3

  return (
    <div ref={ref} aria-hidden="true" className="relative">
      <SceneWindow title="Results · Cell Biology midterm">
        <div className="p-5">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[12px] uppercase tracking-[0.12em] text-muted">Average</p>
              <p className="font-mono text-[30px] font-semibold text-ink">14.2<span className="text-[16px] text-muted"> / 20</span></p>
            </div>
            <Pill tone="ocean">Success rate 81%</Pill>
          </div>
          <div className="mt-5 flex h-32 items-end gap-2">
            {distribution.map((height, index) => (
              <div
                key={index}
                className="lp-bar flex-1 rounded-t-md bg-gradient-to-t from-jade/30 to-jade"
                style={{ height: `${height}%`, transform: `scaleY(${grown ? 1 : 0.05})`, transitionDelay: `${index * 60}ms` }}
              />
            ))}
          </div>
          <div className="mt-5 flex items-center justify-between gap-3">
            <div className="flex gap-2"><Pill><Icon name="download" size={12} /> PDF</Pill><Pill><Icon name="download" size={12} /> CSV</Pill></div>
            <span className={cx('inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-[13px] font-semibold transition-colors duration-300', published ? 'bg-ink/10 text-jade' : 'bg-jade text-white')}>
              {published ? <><Icon name="check" size={14} /> Published</> : 'Publish results'}
            </span>
          </div>
        </div>
      </SceneWindow>

      {published && (
        <div className="lp-enter absolute -bottom-5 right-4 flex items-center gap-3 rounded-xl border border-ink/10 bg-surface px-4 py-3 shadow-[0_20px_50px_-20px_rgb(16_40_33/0.16)]">
          <Icon name="bell" size={16} className="text-honey" />
          <span className="text-[13px] text-ink">32 students notified</span>
        </div>
      )}
    </div>
  )
}
