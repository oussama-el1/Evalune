import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import { Icon } from '@evalune/ui'
import { useInView } from './motion'
import { ctaPrimary, ctaSecondary, Reveal, SectionHeading, SpotlightCard } from './parts'
import { Pen } from './pen'

/*
 * Privacy as a ledger on the exam sheet: what the teacher sees on one side, and on the other what
 * Evalune never records, struck through by the red pen when the list comes into view.
 */

const recorded = [
  { title: 'Events on the exam page', detail: 'Leaving fullscreen, a hidden tab, blocked copy or paste, each with its time.' },
  { title: 'The location result', detail: 'Whether the check passed and the distance from the area.' },
  { title: 'Your answers', detail: 'Saved on the server as you type, so a lost connection loses nothing.' },
]

const neverRecorded = [
  'Camera video',
  'Microphone audio',
  'A recording of the screen',
  'Your exact position',
  'Names or emails sent to the AI',
]

const STRIKE_STEP_MS = 280

export function PrivacySection() {
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="scroll-mt-20 pb-10 pt-20 sm:pb-14 sm:pt-28">
      <div className="mx-auto max-w-[1200px] px-5">
        <SectionHeading
          id="privacy-title"
          exercise={4}
          note="Privacy"
          title={<>Integrity that <Pen mark="underline">respects the student.</Pen></>}
          body="A web page cannot lock a computer, so Evalune blocks what the browser allows and reports the rest. An alert is never proof of cheating: the teacher always decides."
        />

        <Reveal className="mt-12">
          <SpotlightCard className="grid md:grid-cols-2">
            <div className="p-7 sm:p-9">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">What the teacher sees</p>
              <ul className="mt-6 space-y-5">
                {recorded.map((item) => (
                  <li key={item.title} className="flex gap-3.5">
                    <Icon name="check" size={18} className="mt-[3px] shrink-0 text-jade" />
                    <div>
                      <p className="text-[16px] font-medium text-ink">{item.title}</p>
                      <p className="mt-1 text-[15px] leading-[1.55] text-ink-2">{item.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-dashed border-ink/15 p-7 sm:p-9 md:border-l md:border-t-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">Never recorded</p>
              <StruckList items={neverRecorded} />
              <p className="mt-6 font-hand text-[24px] leading-tight text-oxide">Fair, without watching anyone.</p>
            </div>
          </SpotlightCard>
        </Reveal>
      </div>
    </section>
  )
}

/** A list the red pen strikes through, one line after the other, once it is in view. */
function StruckList({ items }: { items: string[] }) {
  const [ref, shown] = useInView<HTMLUListElement>({ once: true, rootMargin: '0px 0px -15% 0px' })

  return (
    <ul ref={ref} className="mt-6 space-y-3.5">
      {items.map((item, index) => (
        <li key={item} className="flex items-center gap-3.5 text-[17px] text-muted">
          <Icon name="x" size={18} className="shrink-0 text-oxide" />
          <span className="relative whitespace-nowrap">
            {item}
            {shown && (
              <svg aria-hidden="true" viewBox="0 0 200 12" preserveAspectRatio="none" className="absolute -left-[3%] top-1/2 h-[0.5em] w-[106%] -translate-y-1/2 overflow-visible">
                <path
                  d="M2 8C50 4 120 9 198 3"
                  pathLength={1}
                  className="lp-pen lp-pen-write"
                  style={{ '--d': `${300 + index * STRIKE_STEP_MS}ms`, strokeWidth: 2.2 } as CSSProperties}
                />
              </svg>
            )}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** The end of the exam sheet, with the call to action. */
export function FinalCallToAction() {
  return (
    <section aria-labelledby="cta-title">
      <div className="mx-auto max-w-[1200px] px-5 pb-24 pt-16 sm:pb-28 sm:pt-20">
        <Reveal className="sm:pl-8">
          <p className="font-hand text-[28px] leading-none text-biro">End of the paper. Good luck!</p>
          <h2 id="cta-title" className="mt-6 max-w-[820px] text-[38px] font-semibold leading-[1.04] tracking-[-0.04em] text-ink sm:text-[64px]">
            Your next exam, without the <Pen mark="circle">retyping.</Pen>
          </h2>
          <p className="mt-6 max-w-[520px] text-[17px] leading-[1.6] text-ink-2">
            Bring the Word file you already have. Evalune does the rest, and leaves every decision to you.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link to="/sign-up" className={ctaPrimary}>
              Create account
              <Icon name="chevronR" size={16} className="transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
            <Link to="/sign-in" className={ctaSecondary}>Sign in</Link>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
