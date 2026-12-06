import { SetMetadata } from '@nestjs/common'

export const IS_PUBLIC_KEY = 'isPublic'

/**
 * Every route needs a signed-in user unless it carries @Public() (on the method, or on the whole
 * controller class). Visitors' routes: register, login, password reset, OAuth, status, legal pages.
 */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true)
