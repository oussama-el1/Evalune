import type { Logger } from '@nestjs/common'

export function runInBackground(logger: Logger, what: string, work: () => Promise<void>): void {
  void work().catch((error: unknown) => {
    const { code, message } = (error ?? {}) as { code?: string; message?: string }
    logger.error(`Background ${what} failed: ${[code, message].filter(Boolean).join(' ') || 'unknown error'}`)
  })
}
