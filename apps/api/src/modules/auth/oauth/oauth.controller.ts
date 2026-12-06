import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'
import type { CurrentUser, OAuthProvider } from '@evalune/contracts'
import { AppError } from '../../../common/errors/app-error'
import { Public } from '../../access-control/decorators/public.decorator'
import { providerFromSegment } from './oauth-redirects'
import { OAuthConfirmDto } from '../dto/oauth-confirm.dto'
import { OAuthConfirmService } from './oauth-confirm.service'
import { OAuthSignInService } from './oauth-sign-in.service'

@Public()
@Controller('auth/oauth')
export class OAuthController {
  constructor(
    private readonly signIn: OAuthSignInService,
    private readonly confirming: OAuthConfirmService,
  ) {}

  /** postAuthOauthConfirm: 200 + session cookie */
  @Post('confirm')
  @HttpCode(HttpStatus.OK)
  confirm(@Body() dto: OAuthConfirmDto, @Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<CurrentUser> {
    return this.confirming.confirm(dto.password, req, res)
  }

  /** getAuthOauthByProviderStart: 302 to the provider, 404 + error pages on errors */
  @Get(':provider/start')
  async start(
    @Param('provider') segment: string,
    @Query('next') next: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const provider = requireProvider(segment)
    res.redirect(HttpStatus.FOUND, await this.signIn.start(provider, next, req, res))
  }

  /** getAuthOauthByProviderLinkStart: 302 to the provider, or to sign-in */
  @Get(':provider/link/start')
  async linkStart(@Param('provider') segment: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    const provider = requireProvider(segment)
    res.redirect(HttpStatus.FOUND, await this.signIn.startLink(provider, req, res))
  }

  /** getAuthOauthByProviderCallback: always 302 to a web page, 404 on errors */
  @Get(':provider/callback')
  async callback(@Param('provider') segment: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    const provider = requireProvider(segment)
    res.redirect(HttpStatus.FOUND, await this.signIn.finish(provider, req, res))
  }
}

export function requireProvider(segment: string): OAuthProvider {
  const provider = providerFromSegment(segment)
  if (!provider) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Sign-in is available with Google or 42 only.')
  return provider
}
