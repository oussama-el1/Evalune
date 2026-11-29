import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common'
import type { Request } from 'express'
import type { LocationVerificationResult } from '@evalune/contracts'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentAuth } from '../auth/session/current-user.decorator'
import type { AuthContext } from '../access-control/auth-context'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { LocationService } from './location.service'
import {
  LocationCheckRequestDto,
  LocationRecheckRequestDto,
} from './dto/location-check.dto'
import { AppError } from '../../common/errors/app-error'
import { AttemptOwnerGuard } from '../access-control/guards/attempt-owner.guard'
import { TypeOfExam } from '../access-control/decorators/exam-types.decorator'
import { ExamTypeGuard } from '../access-control/guards/exam-type.guard'







@UseGuards(RolesGuard , AttemptOwnerGuard , ExamTypeGuard )
@Controller('attempts')
@Roles('student')
@TypeOfExam('on_site')
export class AttemptLocationController
{
  constructor(private readonly locationService: LocationService) {}

  @Post(':attemptId/location-checks')
  @HttpCode(HttpStatus.OK)
  async verifyLocation(@Param('attemptId', ParseUuidPipe) attemptId: string, @Body() dto: LocationCheckRequestDto, @Req() req: Request, @CurrentAuth() auth: AuthContext,): Promise<LocationVerificationResult>
  {
    const clientIp = req.ip ?? req.socket.remoteAddress ?? ''
    if (!clientIp)
        throw new AppError(HttpStatus.BAD_REQUEST , 'BAD_REQUEST' , "Ip address required !")

    return await this.locationService.verifyAttemptLocation(
      attemptId,
      dto,
      clientIp,
      auth,
    )
  }


  @Post(':attemptId/location-recheck')
  @HttpCode(HttpStatus.OK)
  async recheckLocation(@Param('attemptId', ParseUuidPipe) attemptId: string, @Body() dto: LocationRecheckRequestDto, @Req() req: Request, @CurrentAuth() auth: AuthContext,): Promise<LocationVerificationResult>
  {
    const clientIp = req.ip ?? req.socket.remoteAddress ?? ''
    if (!clientIp)
        throw new AppError(HttpStatus.BAD_REQUEST , 'BAD_REQUEST' , "Ip address required !")

    return await this.locationService.recheckAttemptLocation(
      attemptId,
      dto,
      clientIp,
      auth,
    )
  }
}
