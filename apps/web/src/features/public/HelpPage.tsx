import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '@evalune/ui'
import { Biro, Pen, PenWriting } from './landing/pen'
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
    <div className="mx-auto max-w-[820px]">
      <title>Help centre · Evalune</title>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[12px] uppercase tracking-[0.14em] text-ink">
        Help centre
        <span className="hidden h-px w-16 bg-ink/20 sm:block" aria-hidden="true" />
        <Biro className="text-[24px] normal-case leading-none tracking-normal">For students and teachers</Biro>
      </p>
      <h1 className="mt-5 text-[36px] font-semibold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[48px]">
        Questions, <Pen mark="underline">answered.</Pen>
      </h1>
      <p className="mt-4 max-w-[560px] text-[17px] leading-[1.6] text-ink-2">Select a question to open its answer.</p>

      {topics.map((topic, topicIndex) => (
        <section key={topic.id} aria-labelledby={topic.id} className="mt-12">
          <h2 id={topic.id} className="flex items-baseline gap-3 text-[22px] font-semibold tracking-[-0.01em] text-ink">
            <span className="font-mono text-[12px] font-normal uppercase tracking-[0.14em] text-muted">Part {topicIndex + 1}</span>
            {topic.title}
          </h2>
          <div className="mt-4 divide-y divide-dashed divide-ink/15 rounded-2xl border border-ink/10 bg-surface shadow-[0_1px_0_rgb(16_40_33/0.04)]">
            {topic.questions.map(({ question, answer }, index) => (
              // <details> opens and closes by itself: keyboard, screen readers and find-in-page work with no JS.
              <details key={question} className="group px-5 sm:px-6">
                <summary className="flex cursor-pointer list-none items-center gap-4 py-4 text-[16px] font-medium text-ink [&::-webkit-details-marker]:hidden">
                  <Biro className="w-8 shrink-0 text-[21px] leading-none" aria-hidden="true">Q{index + 1}</Biro>
                  <span className="flex-1">{question}</span>
                  <Icon name="chevronD" size={16} className="shrink-0 text-muted transition-transform group-open:rotate-180" />
                </summary>
                <div className="legal-prose pb-5 pl-12 text-[15px] text-ink-2 [&>p:first-child]:mt-0">{answer}</div>
              </details>
            ))}
          </div>
        </section>
      ))}

      <section aria-labelledby="still-need-help" className="mt-12 flex flex-col gap-4 rounded-2xl border border-ink/10 bg-surface p-6 sm:flex-row sm:items-center sm:p-7">
        <PenWriting className="-rotate-3 text-[30px] font-semibold">Still stuck?</PenWriting>
        <div className="sm:border-l sm:border-dashed sm:border-ink/15 sm:pl-6">
          <h2 id="still-need-help" className="text-card font-semibold">Still need help?</h2>
          <p className="mt-1 text-[15px] text-ink-2">
            For a question about an exam, ask your teacher first. For anything else, write to{' '}
            <a href={`mailto:${legalInfo.contactEmail}`} className="text-ever underline underline-offset-2">{legalInfo.contactEmail}</a>.
          </p>
        </div>
      </section>
    </div>
  )
}
