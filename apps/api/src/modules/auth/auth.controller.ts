import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'
import type { AuthSession, CurrentUser } from '@evalune/contracts'
import { Public } from '../access-control/decorators/public.decorator'
import { AuthService } from './auth.service'
import { LoginDto } from './dto/login.dto'
import { CurrentUser as SignedIn } from './session/current-user.decorator'
import type { SessionUser } from './session/session.types'

/** auth controler */
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** postAuthLogin: 200 + session cookie, 401, 403, 422, 429. */
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto, @Req() req: Request): Promise<CurrentUser> {
    return this.auth.login(dto, req)
  }

  /** postAuthLogout: 204 and the cookie cleared. */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    return this.auth.logout(req, res)
  }

  /** getAuthSession: the signed-in user, their organizations and when the session ends. */
  @Get('session')
  session(@SignedIn() user: SessionUser, @Req() req: Request): Promise<AuthSession> {
    return this.auth.getSession(user.userId, req)
  }
}
