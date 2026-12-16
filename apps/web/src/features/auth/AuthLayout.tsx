import { Outlet } from 'react-router'
import { Biro, CircleTick, HandNumber, Pen, PenWriting } from '@/features/public/landing/pen'
import { Avatar, people } from '@/features/public/landing/people'

/*
 * The frame of the sign-in, sign-up and password pages: the form is a white exam sheet with its own
 * red margin; beside it, three reasons numbered by hand and ticked by the teacher's red pen.
 */

const REASONS: [string, string][] = [
  ['Fair exams in a normal browser', 'Fullscreen, focus and tab checks. Teachers review every alert.'],
  ['Server-held timer and autosave', 'Answers are confirmed by the server. A dropped connection never resets the clock.'],
  ['Teacher decides every grade', 'AI suggests short-answer scores; nothing is published before the teacher reviews it.'],
]

const TICK_STEP_MS = 450

export function AuthLayout() {
  return (
    <div className="grid gap-12 lg:grid-cols-[470px_1fr] lg:items-center lg:gap-16 lg:py-4">
      <div className="relative rounded-2xl border border-ink/10 bg-surface p-6 pl-10 shadow-[0_1px_0_rgb(16_40_33/0.04),0_30px_60px_-30px_rgb(16_40_33/0.22)] sm:p-9 sm:pl-14">
        <span className="pointer-events-none absolute bottom-0 left-6 top-0 w-px bg-oxide/30 sm:left-9" aria-hidden="true" />
        <Outlet />
      </div>

      <aside aria-label="Why Evalune" className="hidden lg:block">
        <Biro className="text-[28px] leading-none">Why schools use Evalune</Biro>
        <ol className="mt-8 space-y-7">
          {REASONS.map(([title, body], index) => (
            <li key={title} className="flex gap-5">
              <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-ink/20 bg-surface" aria-hidden="true">
                <HandNumber value={index + 1} className="text-biro" />
                {/* The teacher's tick, drawn over the whole circle and the number. */}
                <CircleTick delay={500 + index * TICK_STEP_MS} />
              </span>
              <div>
                <p className="text-[17px] font-semibold text-ink">{title}</p>
                <p className="mt-1 max-w-[420px] text-[15px] leading-[1.55] text-ink-2">{body}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-10 flex max-w-[420px] items-center gap-4 rounded-2xl border border-ink/10 bg-surface px-5 py-4" aria-hidden="true">
          <Avatar person="amina" size={40} className="ring-0" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-[14px] font-medium text-ink">{people.amina.short}</p>
            <p className="text-[13px] text-muted">Networks final · results published</p>
          </div>
          <p className="flex items-baseline gap-1 pr-1">
            <Pen mark="circle" delay={1600}>
              <PenWriting delay={1300} className="px-1 text-[36px] font-bold">15</PenWriting>
            </Pen>
            <PenWriting delay={1500} className="text-[20px] font-semibold">/20</PenWriting>
          </p>
        </div>
      </aside>
    </div>
  )
}
