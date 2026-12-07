import { Navigate } from 'react-router'
import { Icon, type IconName } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { useSession } from '@/lib/session'
import { landingPath } from '@/features/auth/landing'
import { ExamPreview } from './ExamPreview'

/* PublicWelcome, route / (US-43). From reference/figma-make/src/features/public-auth/screens.tsx.
   Every promise on this page must match docs/features.md. */

const audiences = [
  {
    title: 'For teachers',
    points: [
      'Import DOCX or CSV, then confirm every question before it is saved',
      'Remote windows or on-site sessions with map area, school network, and room code',
      'Live monitor with lock, message, add time, and manual admission',
      'Suggested short-answer scores that you confirm or change',
    ],
  },
  {
    title: 'For students',
    points: [
      'Join from an invitation or an open link',
      'System check before the exam, with plain instructions to fix issues',
      'Answers saved to the server as you go; reconnecting never resets the clock',
      'Results appear only after your teacher publishes them',
    ],
  },
]

const commitments: { icon: IconName; title: string; body: string }[] = [
  { icon: 'shield', title: 'No camera or microphone', body: 'No video, audio, or screen recording, ever. Location checks store only pass/fail and distance.' },
  { icon: 'grading', title: 'Evidence, not verdicts', body: 'Integrity alerts are signals for review. The teacher decides whether an attempt stands.' },
  { icon: 'layers', title: 'Runs on our own servers', body: 'Question import and answer suggestions are processed on Evalune infrastructure.' },
]

export function WelcomePage() {
  const { state } = useSession()
  if (state.status === 'loading') return null
  if (state.status === 'signed-in') return <Navigate to={landingPath(state.session.user)} replace />

  return (
    <>
      <title>Evalune · Online exams for schools and universities</title>

      <section className="grid gap-12 border-b border-line pb-16 pt-4 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-7">
          <p className="text-meta font-medium uppercase tracking-[0.1em] text-ever">Online examinations for schools and universities</p>
          <h1 className="mt-4 max-w-xl text-[34px] font-semibold leading-[40px] tracking-[-0.02em] sm:text-display">
            Set, sit, and review exams with a clear record of what happened.
          </h1>
          <p className="mt-5 max-w-lg text-body text-ink-2">
            Evalune imports your existing papers, runs them in a secure fullscreen browser session with a server-held timer,
            and leaves every grade and integrity decision to the teacher.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <LinkButton to="/sign-up" variant="primary" size="lg">Create account</LinkButton>
            <LinkButton to="/sign-in" size="lg">Sign in</LinkButton>
          </div>
          <p className="mt-4 text-meta text-muted">Have an exam link from your teacher? Open it directly to join.</p>
        </div>
        <div className="border-line lg:col-span-5 lg:border-l lg:pl-8">
          <ExamPreview />
        </div>
      </section>

      <section aria-label="Features" className="my-14 grid gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-2">
        {audiences.map((audience) => (
          <div key={audience.title} className="bg-surface p-8">
            <h2 className="text-section font-semibold">{audience.title}</h2>
            <ul className="mt-5 space-y-3">
              {audience.points.map((point) => (
                <li key={point} className="flex gap-3 text-[15px] text-ink-2">
                  <Icon name="check" size={18} className="mt-0.5 text-ever" />
                  {point}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section aria-labelledby="commitments-title" className="pb-8">
        {/* Visually hidden, but keeps the heading levels in order (h1 → h2 → h3) for screen readers. */}
        <h2 id="commitments-title" className="sr-only">Our commitments</h2>
        <div className="grid gap-8 md:grid-cols-3">
          {commitments.map((commitment) => (
            <div key={commitment.title}>
              <Icon name={commitment.icon} size={20} className="text-ever" />
              <h3 className="mt-3 text-card font-semibold">{commitment.title}</h3>
              <p className="mt-1 text-[14px] text-muted">{commitment.body}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
