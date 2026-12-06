import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createTransport, type Transporter } from 'nodemailer'
import { LOGO_CID } from './email-layout'
import { EVALUNE_MARK_PNG } from './email-logo'

export interface SmtpSettings {
  host: string
  port: number
  secure: boolean
  requireTLS?: boolean
  auth?: { user: string; pass: string }
}

export interface MailMessage {
  to: string
  subject: string
  /** Plain-text version: always sent, read by mail clients that don't show HTML. */
  text: string
  html?: string
}

/**
 * The one way the API sends email: SMTP to SMTP_HOST:SMTP_PORT (Mailpit in development and
 * evaluation, docs/architecture.md), with a login when SMTP_USER is set. Sent directly for now; when
 * the team picks a Redis queue, only the inside of `send` changes, not its callers.
 */
@Injectable()
export class MailService implements OnModuleDestroy {
  private readonly logger = new Logger(MailService.name)
  private readonly transporter: Transporter
  private readonly from: string

  constructor(config: ConfigService) {
    this.transporter = createTransport(smtpSettings(config))
    this.from = config.getOrThrow<string>('MAIL_FROM')
  }

  async send(message: MailMessage): Promise<void> {
    try {
      await this.transporter.sendMail({ from: this.from, ...message, attachments: inlineImagesFor(message) })
    } catch (error) {
      const { code, message: reason } = error as { code?: string; message?: string }
      this.logger.error(`Could not send "${message.subject}": ${[code, reason].filter(Boolean).join(' ')}`)
      throw error
    }
  }

  onModuleDestroy(): void {
    this.transporter.close()
  }
}

export function smtpSettings(config: ConfigService): SmtpSettings {
  const settings = {
    host: config.getOrThrow<string>('SMTP_HOST'),
    port: Number(config.getOrThrow<string>('SMTP_PORT')),
    secure: readSecure(config.get<string>('SMTP_SECURE')),
  }
  const user = config.get<string>('SMTP_USER')?.trim()
  const pass = config.get<string>('SMTP_PASSWORD')

  if (!user && !pass) return settings
  if (!user) throw new Error('SMTP_USER is required when SMTP_PASSWORD is set.')
  if (!pass) throw new Error('SMTP_PASSWORD is required when SMTP_USER is set.')
  return { ...settings, requireTLS: true, auth: { user, pass } }
}

function readSecure(value: string | undefined): boolean {
  const text = value?.trim().toLowerCase()
  if (!text || text === 'false') return false
  if (text === 'true') return true
  throw new Error('SMTP_SECURE must be true or false.')
}

function inlineImagesFor(message: MailMessage) {
  if (!message.html?.includes(`cid:${LOGO_CID}`)) return []
  return [{ filename: 'evalune.png', content: EVALUNE_MARK_PNG, contentType: 'image/png', cid: LOGO_CID }]
}
