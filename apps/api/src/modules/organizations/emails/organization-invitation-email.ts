import { renderEmail, strong } from '../../notifications/mail/email-layout'
import type { MailMessage } from '../../notifications/mail/mail.service'

interface InvitationEmailInput {
  to: string
  organizationName: string
  inviterName: string
  link: string
}

export function organizationInvitationEmail({ to, organizationName, inviterName, link }: InvitationEmailInput): MailMessage {
  const email = renderEmail({
    subject: `Join ${organizationName} on Evalune`,
    preheader: `${inviterName} invited you to join as a teacher.`,
    heading: `Join ${organizationName}`,
    paragraphs: [[`${inviterName} invited you to join `, strong(organizationName), ' as a teacher on Evalune.']],
    button: { label: 'Accept the invitation', href: link },
    notes: [
      `No Evalune account yet? Create one with this email address (${to}) first, then open the link again.`,
      'This link expires in 7 days.',
      "If you weren't expecting it, ignore this email: nothing will happen.",
    ],
    reason: `You get this email because ${inviterName} invited this address to an organization on Evalune.`,
  })
  return { to, ...email }
}
