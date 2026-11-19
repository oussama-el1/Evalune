import { SetMetadata } from '@nestjs/common'

import type {MembershipRole } from '@evalune/contracts'

export const  ORGANIZATION_ROLES_KEY = 'organization_roles'

export const OrganizationRoles = (...roles:MembershipRole[]) => SetMetadata(ORGANIZATION_ROLES_KEY , roles);
