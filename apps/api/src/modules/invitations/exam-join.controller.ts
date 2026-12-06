// Owner: Member 1
import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'
import type { JoinExamResult, PublicExamSummary } from '@evalune/contracts'
import type { AuthContext } from '../access-control/auth-context'
import { Public } from '../access-control/decorators/public.decorator'
import { CurrentAuth } from '../auth/session/current-user.decorator'
import { SessionService } from '../auth/session/session.service'
import { ExamJoinService } from './exam-join.service'

@Controller('public/exams/join')
export class ExamJoinController {
  constructor(
    private readonly examJoin: ExamJoinService,
    private readonly sessions: SessionService,
  ) {}

  /** getPublicExamsJoinByCode */
  @Public()
  @Get(':code')
  async summary(
    @Param('code') code: string,
    @Query('i') invitationId: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PublicExamSummary> {
    const viewer = await this.sessions.getSessionUser(req, res)
    return this.examJoin.getPublicSummary(code, viewer?.userId ?? null, invitationId)
  }

  /** postPublicExamsJoinByCode */
  @Post(':code')
  @HttpCode(HttpStatus.OK)
  join(@Param('code') code: string, @CurrentAuth() auth: AuthContext): Promise<JoinExamResult> {
    return this.examJoin.join(code, auth)
  }
}
