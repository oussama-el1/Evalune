import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '@evalune/ui'
import { legalInfo } from './legal/legalInfo'

/* SharedHelpPage, route /help (US-43). Public, so people who cannot sign in can still get help
   (the footer links here). Answers come from docs/features.md; update them when a feature changes. */

type Question = { question: string; answer: ReactNode }

const topics: { id: string; title: string; questions: Question[] }[] = [
  {
    id: 'taking-an-exam',
    title: 'Taking an exam',
    questions: [
      {
        question: 'How do I join an exam?',
        answer: (
          <p>
            Open the link from your teacher's invitation email, or the open link they shared. If you have no account,
            sign up from that page; your email is filled in for you. Some exams need the teacher's approval before you
            can start. You must verify your email address before you can join.
          </p>
        ),
      },
      {
        question: 'What happens if my connection drops?',
        answer: (
          <p>
            Every answer is saved on the server as soon as you change it. If the connection drops, the page keeps your
            unsent answers and sends them when it reconnects. If you refresh or reopen the browser, you return to where
            you were. The timer runs on the server, so it does not stop, and changing your computer's clock does nothing.
          </p>
        ),
      },
      {
        question: 'Can I open the exam in two tabs or on two devices?',
        answer: <p>No. An exam attempt has one live connection; a second tab or device is refused and your teacher is alerted.</p>,
      },
      {
        question: 'Why does the exam need fullscreen?',
        answer: (
          <p>
            Depending on the security level your teacher chose, the questions are hidden while you are out of
            fullscreen, and leaving it is recorded for the teacher. Evalune never uses your camera, microphone or
            screen.
          </p>
        ),
      },
      {
        question: 'Why does an on-site exam ask for my location or a room code?',
        answer: (
          <p>
            To check that you are in the exam room. Your browser asks your permission, and we store only whether the
            check passed and the distance, never your position. If the check fails, you see why, and the teacher can
            let you in manually.
          </p>
        ),
      },
      {
        question: 'When will I see my results?',
        answer: <p>When your teacher publishes them. The teacher reviews every score first, including any score suggested by the AI.</p>,
      },
    ],
  },
  {
    id: 'running-exams',
    title: 'Running exams',
    questions: [
      {
        question: 'Can I reuse my existing exam papers?',
        answer: (
          <p>
            Yes. Upload a .docx or .csv file (up to 10 MB); templates are provided for both. You check every imported
            question in a preview, and fix or delete the unclear ones, before anything is saved.
          </p>
        ),
      },
      {
        question: 'How do students get into my exam?',
        answer: (
          <p>
            Invite-only (the default): paste the students' email addresses and they receive the link. Or share an open
            link, with or without your approval before each student starts. The link stops working when the exam window
            closes.
          </p>
        ),
      },
      {
        question: 'Who decides the grades?',
        answer: (
          <p>
            You do. Multiple-choice answers are corrected against the key you confirmed. For short answers, the AI
            suggests a score with a reason and a confidence level; you accept or change each one, and nothing is
            published until you do.
          </p>
        ),
      },
      {
        question: 'What should I do with an integrity alert?',
        answer: <p>Treat it as evidence to review, not as proof. The integrity report shows each student's timeline, and you decide whether the attempt stands.</p>,
      },
    ],
  },
  {
    id: 'account-and-data',
    title: 'Your account and data',
    questions: [
      {
        question: 'I forgot my password.',
        answer: <p>Use "Forgot password" on the sign-in page. We email you a link that works once.</p>,
      },
      {
        question: 'How do I delete my account or get a copy of my data?',
        answer: (
          <p>
            Write to <a href={`mailto:${legalInfo.contactEmail}`}>{legalInfo.contactEmail}</a>. We answer within one
            month. See <Link to="/privacy#your-rights">your rights</Link> in the Privacy Policy.
          </p>
        ),
      },
      {
        question: 'What does Evalune store about me?',
        answer: (
          <p>
            Everything is listed in the <Link to="/privacy#what-we-collect">Privacy Policy</Link>, including what we never
            collect.
          </p>
        ),
      },
    ],
  },
]

export function HelpPage() {
  return (
    <div className="mx-auto max-w-[720px]">
      <title>Help centre · Evalune</title>
      <h1 className="text-title font-semibold">Help centre</h1>
      <p className="mt-2 text-body text-muted">Answers for students and teachers. Select a question to open it.</p>

      {topics.map((topic) => (
        <section key={topic.id} aria-labelledby={topic.id} className="mt-10">
          <h2 id={topic.id} className="text-section font-semibold">{topic.title}</h2>
          <div className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
            {topic.questions.map(({ question, answer }) => (
              // <details> opens and closes by itself: keyboard, screen readers and find-in-page work with no JS.
              <details key={question} className="group px-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[15px] font-medium text-ink [&::-webkit-details-marker]:hidden">
                  {question}
                  <Icon name="chevronD" size={16} className="text-muted transition-transform group-open:rotate-180" />
                </summary>
                <div className="legal-prose pb-5 text-[14px] text-ink-2 [&>p:first-child]:mt-0">{answer}</div>
              </details>
            ))}
          </div>
        </section>
      ))}

      <section aria-labelledby="still-need-help" className="mt-10 rounded-xl border border-line bg-surface p-6">
        <h2 id="still-need-help" className="text-card font-semibold">Still need help?</h2>
        <p className="mt-1 text-[14px] text-muted">
          For a question about an exam, ask your teacher first. For anything else, write to{' '}
          <a href={`mailto:${legalInfo.contactEmail}`} className="text-ever underline underline-offset-2">{legalInfo.contactEmail}</a>.
        </p>
      </section>
    </div>
  )
}
