import { SetMetadata } from '@nestjs/common'
import type { PlatformRole} from '@evalune/contracts'

export const ROLE_KEYS = 'roles'

export const Roles = (...roles: PlatformRole[]) => SetMetadata(ROLE_KEYS, roles);
