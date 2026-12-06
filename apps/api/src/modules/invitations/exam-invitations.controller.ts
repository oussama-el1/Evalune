// Owner: Member 1
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, UseGuards } from '@nestjs/common'
import type { ExamInvitation, ExamInvitationList, ExamJoinLink, InviteStudentsResult } from '@evalune/contracts'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { ExamOwnerGuard } from '../access-control/guards/exam-owner.guard'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser as SignedIn } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { CurrentExam } from '../exams/decorators/current-exam.decorator'
import type { ExamAccessInfo } from '../exams/exams.service'
import { InviteStudentContactsDto } from './dto/invite-student-contacts.dto'
import { InviteStudentsDto } from './dto/invite-students.dto'
import { UpdateJoinLinkDto } from './dto/update-join-link.dto'
import { ExamInvitationsService } from './exam-invitations.service'
import { JoinLinkService } from './join-link.service'

@Controller('exams/:examId')
@Roles('teacher')
@UseGuards(RolesGuard, ExamOwnerGuard)
export class ExamInvitationsController {
  constructor(
    private readonly invitations: ExamInvitationsService,
    private readonly joinLink: JoinLinkService,
  ) {}

  @Get('invitations')
  list(@CurrentExam() exam: ExamAccessInfo): Promise<ExamInvitationList> {
    return this.invitations.list(exam)
  }

  @Post('invitations/bulk')
  @HttpCode(HttpStatus.OK)
  invite(@CurrentExam() exam: ExamAccessInfo, @Body() dto: InviteStudentsDto): Promise<InviteStudentsResult> {
    return this.invitations.invite(exam, dto.emails)
  }

  @Post('invitations/contacts')
  @HttpCode(HttpStatus.OK)
  inviteContacts(
    @SignedIn() user: SessionUser,
    @CurrentExam() exam: ExamAccessInfo,
    @Body() dto: InviteStudentContactsDto,
  ): Promise<InviteStudentsResult> {
    return this.invitations.inviteContacts(exam, user.userId, dto.userIds)
  }

  @Get('join-link')
  getJoinLink(@CurrentExam() exam: ExamAccessInfo): Promise<ExamJoinLink> {
    return this.joinLink.get(exam)
  }

  @Put('join-link')
  updateJoinLink(@CurrentExam() exam: ExamAccessInfo, @Body() dto: UpdateJoinLinkDto): Promise<ExamJoinLink> {
    return this.joinLink.update(exam, dto)
  }

  @Post('invitations/:invitationId/approve')
  @HttpCode(HttpStatus.OK)
  approve(@CurrentExam() exam: ExamAccessInfo, @Param('invitationId', ParseUuidPipe) id: string): Promise<ExamInvitation> {
    return this.invitations.approve(exam, id)
  }

  @Post('invitations/:invitationId/deny')
  @HttpCode(HttpStatus.OK)
  deny(@CurrentExam() exam: ExamAccessInfo, @Param('invitationId', ParseUuidPipe) id: string): Promise<ExamInvitation> {
    return this.invitations.deny(exam, id)
  }

  @Post('invitations/:invitationId/resend')
  @HttpCode(HttpStatus.OK)
  resend(@CurrentExam() exam: ExamAccessInfo, @Param('invitationId', ParseUuidPipe) id: string): Promise<ExamInvitation> {
    return this.invitations.resend(exam, id)
  }

  @Post('invitations/:invitationId/revoke')
  @HttpCode(HttpStatus.OK)
  revoke(@CurrentExam() exam: ExamAccessInfo, @Param('invitationId', ParseUuidPipe) id: string): Promise<ExamInvitation> {
    return this.invitations.revoke(exam, id)
  }
}
