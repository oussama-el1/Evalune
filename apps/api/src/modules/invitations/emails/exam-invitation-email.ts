import { renderEmail, strong } from '../../notifications/mail/email-layout'
import type { MailMessage } from '../../notifications/mail/mail.service'

interface ExamInvitationEmailInput {
  to: string
  examTitle: string
  organizationName: string
  teacherName: string
  windowStartsAt: Date
  windowEndsAt: Date
  durationMinutes: number
  link: string
}

const UTC_DATE_TIME = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
})

export function examInvitationEmail(input: ExamInvitationEmailInput): MailMessage {
  const { to, examTitle, organizationName, teacherName, link } = input
  const email = renderEmail({
    subject: `You're invited to the exam ${examTitle}`,
    preheader: `${teacherName} invited you. Opens ${utc(input.windowStartsAt)}.`,
    heading: "You're invited to an exam",
    paragraphs: [[`${teacherName} (${organizationName}) invited you to `, strong(examTitle), ' on Evalune.']],
    details: [
      { label: 'Exam', value: examTitle },
      { label: 'Opens', value: utc(input.windowStartsAt) },
      { label: 'Closes', value: utc(input.windowEndsAt) },
      { label: 'Duration', value: `${input.durationMinutes} minutes` },
    ],
    button: { label: 'Join the exam', href: link },
    notes: [
      `No Evalune account yet? Create one with this email address (${to}) first, then open the link again.`,
      'This link stops working when the exam closes.',
      "If you weren't expecting it, ignore this email.",
    ],
    reason: `You get this email because ${teacherName} invited this address to an exam on Evalune.`,
  })
  return { to, ...email }
}

function utc(date: Date): string {
  return `${UTC_DATE_TIME.format(date)} UTC`
}
