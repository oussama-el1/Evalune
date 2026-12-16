import { useEffect, useRef, useState, type ComponentType } from 'react'
import { cx } from '@evalune/ui'
import { GradingScene, ImportScene, InviteScene, LocationScene, ResultsScene, SecureScene } from './scenes'
import { SectionHeading } from './parts'
import { CircleTick, HandNumber, Pen } from './pen'

type Step = { label: string; title: string; body: string; Scene: ComponentType }

const steps: Step[] = [
  {
    label: 'Import', Scene: ImportScene,
    title: 'Import the exam you already have',
    body: 'Upload a Word .docx or a CSV file. Evalune turns it into questions with their type, points and answer key, and you check every row before it is saved.',
  },
  {
    label: 'Invite', Scene: InviteScene,
    title: 'Publish and invite in a minute',
    body: 'Choose remote or on-site, the time window, the duration and the security level. Invite a list of emails, or share an open link and approve who joins.',
  },
  {
    label: 'Location', Scene: LocationScene,
    title: 'Prove the room, not the person',
    body: 'For on-site exams, students start only inside the area you pinned on the map, on the school network, or with the room code from the projector. Only the result and the distance are stored, never the exact position.',
  },
  {
    label: 'Secure exam', Scene: SecureScene,
    title: 'A secure exam in a normal browser',
    body: 'Fullscreen, blocked copy and paste, tab and focus tracking, one session per student and a timer held by the server. Answers save as they change and survive a lost connection.',
  },
  {
    label: 'Grading', Scene: GradingScene,
    title: 'AI suggests, the teacher decides',
    body: 'Multiple-choice questions are graded instantly from the answer key. For short answers, AI suggests a score with a reason and a confidence level, and you accept or change every one.',
  },
  {
    label: 'Results', Scene: ResultsScene,
    title: 'Publish results with context',
    body: 'See the average, the score distribution and the success rate of each question, export PDF and CSV, then publish. Students get a notification and see their scores.',
  },
]

/** Index of the step closest to the middle of the screen. */
function useActiveStep(count: number) {
  const refs = useRef<(HTMLElement | null)[]>([])
  const [active, setActive] = useState(0)

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.step))
      }
    }, { rootMargin: '-45% 0px -45% 0px' })

    refs.current.slice(0, count).forEach((element) => element && observer.observe(element))
    return () => observer.disconnect()
  }, [count])

  return { refs, active }
}

export function HowItWorks() {
  const { refs, active } = useActiveStep(steps.length)
  const ActiveScene = steps[active].Scene
  const progress = ((active + 1) / steps.length) * 100

  return (
    <section id="how-it-works" aria-labelledby="how-title" className="relative scroll-mt-20 py-20 sm:py-28">
      <div className="mx-auto max-w-[1200px] px-5">
        <SectionHeading
          id="how-title"
          exercise={1}
          note="How it works · 6 steps"
          title={<>One flow, from the paper to the <Pen mark="underline">published grade.</Pen></>}
          body="Six steps that replace retyping, paper piles and evenings of grading."
        />

        <div className="mt-20 grid gap-16 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div className="relative">
            <div className="absolute bottom-0 left-[21px] top-0 hidden border-l border-dashed border-ink/20 lg:block" aria-hidden="true">
              <div className="-ml-[1.5px] w-[2px] bg-jade transition-[height] duration-700 ease-out" style={{ height: `${progress}%` }} />
            </div>

            <ol>
              {steps.map((step, index) => (
                <li
                  key={step.label}
                  ref={(element) => { refs.current[index] = element }}
                  data-step={index}
                  className="relative pb-16 last:pb-0 lg:flex lg:min-h-[62vh] lg:items-center lg:pb-0 lg:pl-16"
                >
                  <StepText step={step} index={index} active={index === active} done={index < active} />
                  <div className="mt-8 lg:hidden"><step.Scene /></div>
                </li>
              ))}
            </ol>
          </div>

          <div className="hidden lg:block">
            <div className="sticky top-[calc(50vh-230px)]">
              <div key={active} className="lp-enter">
                <ActiveScene />
              </div>
              <div className="mt-8 flex justify-center gap-2" aria-hidden="true">
                {steps.map((step, index) => (
                  <span key={step.label} className={cx('h-1.5 rounded-full transition-all duration-500', index === active ? 'w-8 bg-jade' : 'w-1.5 bg-ink/20')} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** The step's number, written by hand in a circle on the timeline. The red pen ticks steps already passed. */
function StepMarker({ index, active, done }: { index: number; active: boolean; done: boolean }) {
  return (
    <span
      className={cx(
        'relative z-10 flex h-11 w-11 items-center justify-center rounded-full border bg-surface transition-colors duration-500 lg:absolute lg:left-0 lg:top-1/2 lg:-translate-y-1/2',
        active ? 'border-jade text-jade' : 'border-ink/20 text-biro',
      )}
    >
      <HandNumber value={index + 1} />
      {done && <CircleTick />}
    </span>
  )
}

function StepText({ step, index, active, done }: { step: Step; index: number; active: boolean; done: boolean }) {
  return (
    <div>
      {/* The marker stays solid so the timeline line never shows through it; only the text fades. */}
      <StepMarker index={index} active={active} done={done} />
      <div className={cx('transition-opacity duration-500 lg:opacity-40', active && 'lg:opacity-100')}>
        <p className="mt-5 font-mono text-[12px] uppercase tracking-[0.14em] text-jade lg:mt-0">{step.label}</p>
        <h3 className="mt-3 text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[30px]">{step.title}</h3>
        <p className="mt-4 max-w-[460px] text-[16px] leading-[1.65] text-ink-2">{step.body}</p>
      </div>
    </div>
  )
}
