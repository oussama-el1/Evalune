import { SetMetadata } from '@nestjs/common'
import { PlatformRole } from '../../../common/interfaces/authenticated-user.interface'

export const ROLE_KEYS = 'roles'

export const Roles = (...roles: PlatformRole[]) => SetMetadata(ROLE_KEYS, roles);
