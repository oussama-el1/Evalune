import { link, renderEmail } from '../../notifications/mail/email-layout'
import type { MailMessage } from '../../notifications/mail/mail.service'

export function verificationEmail(to: string, confirmUrl: string): MailMessage {
  const email = renderEmail({
    subject: 'Confirm your email address for Evalune',
    preheader: 'One click to finish creating your Evalune account.',
    heading: 'Confirm your email address',
    paragraphs: [['Thanks for signing up. Confirm this address to finish creating your Evalune account; you will be signed in right away.']],
    button: { label: 'Confirm my email', href: confirmUrl },
    notes: ['This link works once and expires in 24 hours.', "If you didn't create an account, ignore this email: nothing will happen."],
    reason: 'You get this email because someone signed up on Evalune with this address.',
  })
  return { to, ...email }
}

export function alreadyRegisteredEmail(to: string, signInUrl: string, resetUrl: string): MailMessage {
  const email = renderEmail({
    subject: 'You already have an Evalune account',
    preheader: 'Sign in with your existing account instead.',
    heading: 'You already have an account',
    paragraphs: [
      ['Someone, probably you, tried to create an Evalune account with this email address. You already have one, so just sign in.'],
      ['Forgot your password? ', link('Choose a new one', resetUrl), '.'],
    ],
    button: { label: 'Sign in', href: signInUrl },
    notes: ["If it wasn't you, ignore this email: your account hasn't changed."],
    reason: 'You get this email because someone tried to sign up on Evalune with this address.',
  })
  return { to, ...email }
}

export function passwordResetEmail(to: string, resetUrl: string): MailMessage {
  const email = renderEmail({
    subject: 'Reset your Evalune password',
    preheader: 'Choose a new password for your Evalune account.',
    heading: 'Reset your password',
    paragraphs: [['We got a request to reset the password of your Evalune account. Choose a new one with the button below.']],
    button: { label: 'Choose a new password', href: resetUrl },
    notes: ['This link works once and expires in 1 hour.', "If you didn't ask for it, ignore this email: your password stays the same."],
    reason: 'You get this email because a password reset was asked for this address on Evalune.',
  })
  return { to, ...email }
}

export function noPasswordEmail(to: string, signInUrl: string): MailMessage {
  const email = renderEmail({
    subject: 'Your Evalune account has no password',
    preheader: 'This account signs in with Google or 42.',
    heading: 'Your account has no password',
    paragraphs: [
      ['Someone, probably you, asked to reset the password of this Evalune account.'],
      ['This account signs in with Google or 42, so there is no password to reset. Sign in the same way as before.'],
    ],
    button: { label: 'Sign in', href: signInUrl },
    notes: ["If it wasn't you, ignore this email: your account hasn't changed."],
    reason: 'You get this email because a password reset was asked for this address on Evalune.',
  })
  return { to, ...email }
}

export function passwordChangedEmail(to: string, forgotUrl: string): MailMessage {
  const email = renderEmail({
    subject: 'Your Evalune password was changed',
    preheader: 'Every session was signed out. Was it you?',
    heading: 'Your password was changed',
    paragraphs: [
      ['The password of your Evalune account was just changed, and every session was signed out.'],
      ["If it was you, there's nothing else to do. If it wasn't, choose a new password right away."],
    ],
    button: { label: 'Choose a new password', href: forgotUrl },
    reason: 'You get this email because the password of this Evalune account changed.',
  })
  return { to, ...email }
}
