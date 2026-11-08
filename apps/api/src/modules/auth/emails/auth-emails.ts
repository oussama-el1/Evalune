import type { MailMessage } from '../../notifications/mail/mail.service'

export function verificationEmail(to: string, link: string): MailMessage {
  return {
    to,
    subject: 'Confirm your email address for Evalune',
    text: [
      'Hello,',
      '',
      'Confirm your email address to finish creating your Evalune account:',
      link,
      '',
      'This link works once and expires in 24 hours.',
      "If you didn't create an account, ignore this email: nothing will happen.",
    ].join('\n'),
    html: `<p>Hello,</p>
<p>Confirm your email address to finish creating your Evalune account:</p>
<p><a href="${link}">Confirm my email address</a></p>
<p>This link works once and expires in 24 hours.</p>
<p>If you didn't create an account, ignore this email: nothing will happen.</p>`,
  }
}

export function alreadyRegisteredEmail(to: string, signInUrl: string, resetUrl: string): MailMessage {
  return {
    to,
    subject: 'You already have an Evalune account',
    text: [
      'Hello,',
      '',
      'Someone, probably you, tried to create an Evalune account with this email address.',
      'You already have one. Sign in here:',
      signInUrl,
      '',
      'Forgot your password? Choose a new one here:',
      resetUrl,
      '',
      "If it wasn't you, ignore this email: your account hasn't changed.",
    ].join('\n'),
    html: `<p>Hello,</p>
<p>Someone, probably you, tried to create an Evalune account with this email address. You already have one.</p>
<p><a href="${signInUrl}">Sign in</a> · <a href="${resetUrl}">Choose a new password</a></p>
<p>If it wasn't you, ignore this email: your account hasn't changed.</p>`,
  }
}
