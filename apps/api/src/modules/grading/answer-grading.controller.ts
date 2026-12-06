// Owner: Member 3
import { Body, Controller, Get, Headers, HttpStatus, Param, Post, Put, Res, UseGuards } from '@nestjs/common'
import type { ShortAnswerGradingResponse } from '@evalune/contracts'
import type { Response } from 'express'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { SetFinalGradeDto } from './dto/set-final-grade.dto'
import { ShortAnswerGradingService } from './short-answer-grading.service'

/**
 * US-35, one short answer. The path has an answer id, not an exam id, so ExamOwnerGuard can't run:
 * the service repeats its checks (exam owner, organization member, writable on writes) and answers 404 otherwise.
 */
@Controller('answers/:answerId')
@Roles('teacher')
@UseGuards(RolesGuard)
export class AnswerGradingController {
  constructor(private readonly shortAnswers: ShortAnswerGradingService) {}

  @Get('grading')
  getGrading(
    @Param('answerId', ParseUuidPipe) answerId: string,
    @CurrentUser() user: SessionUser,
  ): Promise<ShortAnswerGradingResponse> {
    return this.shortAnswers.getAnswerGrading(answerId, user.userId)
  }

  /**
   * Ask the AI again. JSON: queued, answers 200 with `suggestion.status = pending`.
   * `Accept: text/event-stream`: the reason streams as `delta` events, then `done` with the saved grading
   * (or `error`, and the suggestion is `failed`). Refusals before the stream are normal HTTP errors.
   */
  @Post('suggestion')
  async requestSuggestion(
    @Param('answerId', ParseUuidPipe) answerId: string,
    @CurrentUser() user: SessionUser,
    @Headers('accept') accept: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    if (!accept?.includes('text/event-stream')) {
      res.status(HttpStatus.OK).json(await this.shortAnswers.requestSuggestion(answerId, user.userId))
      return
    }

    const abort = new AbortController()
    const events = await this.shortAnswers.startSuggestionStream(answerId, user.userId, abort.signal)
    res.on('close', () => abort.abort())
    res.status(HttpStatus.OK).set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no', // Nginx must not buffer the stream.
      Connection: 'keep-alive',
    })
    res.flushHeaders()
    try {
      // Leaving the loop early (the teacher closed the page) runs the generator's cleanup.
      for await (const { event, data } of events) {
        if (abort.signal.aborted) break
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
      }
    } finally {
      res.end()
    }
  }

  @Put('final-grade')
  setFinalGrade(
    @Param('answerId', ParseUuidPipe) answerId: string,
    @Body() dto: SetFinalGradeDto,
    @CurrentUser() user: SessionUser,
  ): Promise<ShortAnswerGradingResponse> {
    return this.shortAnswers.setFinalGrade(answerId, dto, user.userId)
  }
}
