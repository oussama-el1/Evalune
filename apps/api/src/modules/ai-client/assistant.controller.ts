// Owner: Member 3
import { Body, Controller, HttpStatus, Post, Res, UseGuards } from '@nestjs/common'
import type { Response } from 'express'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { AssistantService } from './assistant.service'
import { AskAssistantDto } from './dto/ask-assistant.dto'

/** The teacher help assistant (decision G14). Teachers only: the help pages describe the teacher workspace. */
@Roles('teacher')
@UseGuards(RolesGuard)
@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  /**
   * Always answers `text/event-stream`: `delta` pieces, then `done` (the full answer and its sources) or `error`.
   * Refusals before the stream (401, 403, 422, 429 with Retry-After, 503) are normal JSON errors.
   */
  @Post('ask')
  async ask(@Body() dto: AskAssistantDto, @CurrentUser() user: SessionUser, @Res() res: Response): Promise<void> {
    const abort = new AbortController()
    const events = await this.assistant.startAnswerStream(dto.question, user.userId, abort.signal)
    res.on('close', () => abort.abort())
    res.status(HttpStatus.OK).set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no', // Nginx must not buffer the stream.
      Connection: 'keep-alive',
    })
    res.flushHeaders()
    try {
      // Leaving the loop early (the teacher closed the panel) runs the generator's cleanup.
      for await (const { event, data } of events) {
        if (abort.signal.aborted) break
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
      }
    } finally {
      res.end()
    }
  }
}
