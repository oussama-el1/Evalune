import { Link } from 'react-router'
import { Icon } from '@evalune/ui'
import { QuestionJourney } from './QuestionJourney'
import { ctaPrimary, ctaSecondary, Reveal } from './parts'
import { Biro, Pen, PenTick } from './pen'

/* The top of the welcome page: the header of the exam sheet, the headline, and the question demo. */

const paperFields = [
  { label: 'Subject', value: 'Online examinations' },
  { label: 'For', value: 'Schools and universities' },
  { label: 'Duration', value: 'Two minutes' },
]

export function HeroSection() {
  return (
    <section aria-labelledby="hero-title" className="relative">

      <div className="relative mx-auto grid max-w-[1200px] gap-14 px-5 pb-16 pt-10 sm:pt-14 lg:grid-cols-[1fr_1.08fr] lg:gap-12 lg:pb-16">
        <div className="relative sm:pl-8">
          <Reveal>
            <dl className="flex flex-wrap items-baseline gap-x-8 gap-y-1 border-b border-dashed border-ink/20 pb-3">
              {paperFields.map((field) => (
                <div key={field.label} className="flex gap-2">
                  <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted">{field.label}</dt>
                  <dd><Biro className="text-[24px] leading-none">{field.value}</Biro></dd>
                </div>
              ))}
            </dl>
          </Reveal>

          <Reveal delay={80}>
            <h1 id="hero-title" className="relative mt-10 text-[46px] font-semibold leading-[1.02] tracking-[-0.045em] text-ink sm:text-[64px] lg:text-[70px]">
              <PenTick className="absolute -left-[46px] top-3 hidden h-8 w-10 sm:block" delay={1500} />
              From a Word file to results you can <Pen mark="circle" delay={700}>trust.</Pen>
            </h1>
          </Reveal>

          <Reveal delay={160}>
            <p className="mt-8 max-w-[500px] text-[18px] leading-[1.6] text-ink-2">
              Evalune imports the papers you already have, runs them in a secure fullscreen browser session with a
              server-held timer, and helps you grade. Every score and every integrity decision stays with the teacher.
            </p>
          </Reveal>

          <Reveal delay={240}>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link to="/sign-up" className={ctaPrimary}>
                Create account
                <Icon name="chevronR" size={16} className="transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
              <a href="#how-it-works" className={ctaSecondary}>How it works</a>
            </div>
            <p className="mt-5 text-[14px] text-muted">Have an exam link from your teacher? Open it directly to join.</p>
          </Reveal>
        </div>

        <Reveal delay={200} className="lg:pt-2">
          <QuestionJourney />
        </Reveal>
      </div>
    </section>
  )
}
