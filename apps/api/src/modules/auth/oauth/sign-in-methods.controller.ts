import { Controller, Delete, Get, Param } from '@nestjs/common'
import type { SignInMethods } from '@evalune/contracts'
import { CurrentUser as SignedIn } from '../session/current-user.decorator'
import type { SessionUser } from '../session/session.types'
import { OAuthAccountsService } from './oauth-accounts.service'
import { requireProvider } from './oauth.controller'

@Controller('auth')
export class SignInMethodsController {
  constructor(private readonly accounts: OAuthAccountsService) {}

  /** getAuthSignInMethods: 200, 401 */
  @Get('sign-in-methods')
  list(@SignedIn() user: SessionUser): Promise<SignInMethods> {
    return this.accounts.signInMethods(user.userId)
  }

  /** deleteAuthOauthByProviderLink: 200, 401, 404, 409 OAUTH_LAST_SIGN_IN_METHOD */
  @Delete('oauth/:provider/link')
  unlink(@SignedIn() user: SessionUser, @Param('provider') segment: string): Promise<SignInMethods> {
    return this.accounts.unlink(user.userId, requireProvider(segment))
  }
}
