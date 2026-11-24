import type { MailMessage } from '../../notifications/mail/mail.service'
import { escapeHtml } from '../../organizations/emails/organization-invitation-email'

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
  const opens = `${UTC_DATE_TIME.format(input.windowStartsAt)} UTC`
  const closes = `${UTC_DATE_TIME.format(input.windowEndsAt)} UTC`
  const duration = `${input.durationMinutes} minutes`

  return {
    to,
    subject: `You're invited to the exam ${examTitle}`,
    text: [
      'Hello,',
      '',
      `${teacherName} (${organizationName}) invited you to the exam "${examTitle}" on Evalune.`,
      '',
      `Opens: ${opens}`,
      `Closes: ${closes}`,
      `Duration: ${duration}`,
      '',
      'Join the exam here:',
      link,
      '',
      `No Evalune account yet? Create one with this email address (${to}) first, then open the link again.`,
      'This link stops working when the exam closes.',
      "If you weren't expecting it, ignore this email.",
    ].join('\n'),
    html: `<p>Hello,</p>
<p>${escapeHtml(teacherName)} (${escapeHtml(organizationName)}) invited you to the exam <strong>${escapeHtml(examTitle)}</strong> on Evalune.</p>
<p>Opens: ${opens}<br>Closes: ${closes}<br>Duration: ${duration}</p>
<p><a href="${escapeHtml(link)}">Join the exam</a></p>
<p>No Evalune account yet? Create one with this email address (${escapeHtml(to)}) first, then open the link again.</p>
<p>This link stops working when the exam closes.</p>
<p>If you weren't expecting it, ignore this email.</p>`,
  }
}
