import { Controller, Get, Query, UseGuards } from '@nestjs/common'
import type { ContactCandidateList } from '@evalune/contracts'
import { Roles } from '../../access-control/decorators/roles.decorators'
import { RolesGuard } from '../../access-control/guards/roles.guard'
import { CurrentUser as SignedIn } from '../../auth/session/current-user.decorator'
import type { SessionUser } from '../../auth/session/session.types'
import { SearchUsersDto } from '../dto/search-users.dto'
import { ContactsService } from './contacts.service'

@Controller()
@Roles('student', 'teacher')
@UseGuards(RolesGuard)
export class ContactsController {
  constructor(private readonly contacts: ContactsService) {}

  /** getUsersSearch: 200, 422. */
  @Get('users/search')
  search(@SignedIn() user: SessionUser, @Query() dto: SearchUsersDto): Promise<ContactCandidateList> {
    return this.contacts.search(user.userId, dto.query)
  }
}
