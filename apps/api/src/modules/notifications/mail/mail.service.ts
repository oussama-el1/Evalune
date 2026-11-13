import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createTransport, type Transporter } from 'nodemailer'

export interface MailMessage {
  to: string
  subject: string
  /** Plain-text version: always sent, read by mail clients that don't show HTML. */
  text: string
  html?: string
}

/**
 * The one way the API sends email: SMTP to SMTP_HOST:SMTP_PORT (Mailpit in development and
 * evaluation, docs/architecture.md). Sent directly for now; when the team picks a Redis queue, only
 * the inside of `send` changes, not its callers.
 */
@Injectable()
export class MailService implements OnModuleDestroy {
  private readonly logger = new Logger(MailService.name)
  private readonly transporter: Transporter
  private readonly from: string

  constructor(config: ConfigService) {
    this.transporter = createTransport({
      host: config.getOrThrow<string>('SMTP_HOST'),
      port: Number(config.getOrThrow<string>('SMTP_PORT')),
    })
    this.from = config.getOrThrow<string>('MAIL_FROM')
  }

  async send(message: MailMessage): Promise<void> {
    try {
      await this.transporter.sendMail({ from: this.from, ...message })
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
