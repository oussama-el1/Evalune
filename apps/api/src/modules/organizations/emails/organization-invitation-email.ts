import type { MailMessage } from '../../notifications/mail/mail.service'

interface InvitationEmailInput {
  to: string
  organizationName: string
  inviterName: string
  link: string
}

export function organizationInvitationEmail({ to, organizationName, inviterName, link }: InvitationEmailInput): MailMessage {
  return {
    to,
    subject: `Join ${organizationName} on Evalune`,
    text: [
      'Hello,',
      '',
      `${inviterName} invited you to join "${organizationName}" as a teacher on Evalune.`,
      'Accept the invitation here:',
      link,
      '',
      `No Evalune account yet? Create one with this email address (${to}) first, then open the link again.`,
      'This link expires in 7 days.',
      "If you weren't expecting it, ignore this email: nothing will happen.",
    ].join('\n'),
    html: `<p>Hello,</p>
<p>${escapeHtml(inviterName)} invited you to join <strong>${escapeHtml(organizationName)}</strong> as a teacher on Evalune.</p>
<p><a href="${link}">Accept the invitation</a></p>
<p>No Evalune account yet? Create one with this email address (${escapeHtml(to)}) first, then open the link again.</p>
<p>This link expires in 7 days.</p>
<p>If you weren't expecting it, ignore this email: nothing will happen.</p>`,
  }
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
