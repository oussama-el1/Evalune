import { Body, Controller, Delete, Get, Patch, Put } from '@nestjs/common'
import type { CurrentUser } from '@evalune/contracts'
import { CurrentUser as SignedIn } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { SetAvatarDto } from './dto/set-avatar.dto'
import { UpdateProfileDto } from './dto/update-profile.dto'
import { UsersService } from './users.service'

@Controller('users/me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  getProfile(@SignedIn() user: SessionUser): Promise<CurrentUser> {
    return this.users.requireUser(user.userId)
  }

  @Patch()
  updateProfile(@SignedIn() user: SessionUser, @Body() dto: UpdateProfileDto): Promise<CurrentUser> {
    return this.users.updateProfile(user.userId, dto)
  }

  @Put('avatar')
  setAvatar(@SignedIn() user: SessionUser, @Body() dto: SetAvatarDto): Promise<CurrentUser> {
    return this.users.setAvatar(user.userId, dto.fileId)
  }

  @Delete('avatar')
  removeAvatar(@SignedIn() user: SessionUser): Promise<CurrentUser> {
    return this.users.removeAvatar(user.userId)
  }
}
