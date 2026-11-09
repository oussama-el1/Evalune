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

export function passwordResetEmail(to: string, link: string): MailMessage {
  return {
    to,
    subject: 'Reset your Evalune password',
    text: [
      'Hello,',
      '',
      'Choose a new password for your Evalune account:',
      link,
      '',
      'This link works once and expires in 1 hour.',
      "If you didn't ask for it, ignore this email: your password stays the same.",
    ].join('\n'),
    html: `<p>Hello,</p>
<p>Choose a new password for your Evalune account:</p>
<p><a href="${link}">Choose a new password</a></p>
<p>This link works once and expires in 1 hour.</p>
<p>If you didn't ask for it, ignore this email: your password stays the same.</p>`,
  }
}

export function noPasswordEmail(to: string, signInUrl: string): MailMessage {
  return {
    to,
    subject: 'Your Evalune account has no password',
    text: [
      'Hello,',
      '',
      'Someone, probably you, asked to reset the password of this Evalune account.',
      'This account signs in with Google or 42, so it has no password to reset. Sign in here:',
      signInUrl,
      '',
      "If it wasn't you, ignore this email: your account hasn't changed.",
    ].join('\n'),
    html: `<p>Hello,</p>
<p>Someone, probably you, asked to reset the password of this Evalune account.</p>
<p>This account signs in with Google or 42, so it has no password to reset. <a href="${signInUrl}">Sign in</a></p>
<p>If it wasn't you, ignore this email: your account hasn't changed.</p>`,
  }
}

export function passwordChangedEmail(to: string, forgotUrl: string): MailMessage {
  return {
    to,
    subject: 'Your Evalune password was changed',
    text: [
      'Hello,',
      '',
      'The password of your Evalune account was just changed, and every session was signed out.',
      '',
      "If it wasn't you, choose a new password right away:",
      forgotUrl,
    ].join('\n'),
    html: `<p>Hello,</p>
<p>The password of your Evalune account was just changed, and every session was signed out.</p>
<p>If it wasn't you, <a href="${forgotUrl}">choose a new password right away</a>.</p>`,
  }
}
