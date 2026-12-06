import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common'
import type { Contact, ContactCandidateList, ContactPage, ContactRequest, ContactRequestPage } from '@evalune/contracts'
import { Roles } from '../../access-control/decorators/roles.decorators'
import { RolesGuard } from '../../access-control/guards/roles.guard'
import { CurrentUser as SignedIn } from '../../auth/session/current-user.decorator'
import type { SessionUser } from '../../auth/session/session.types'
import { ListContactRequestsDto } from '../dto/list-contact-requests.dto'
import { ListContactsDto } from '../dto/list-contacts.dto'
import { SearchUsersDto } from '../dto/search-users.dto'
import { SendContactRequestDto } from '../dto/send-contact-request.dto'
import { invalidContactUserId } from './contact-errors'
import { ContactsService } from './contacts.service'

const ContactUserId = new ParseUUIDPipe({ exceptionFactory: invalidContactUserId })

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

  /** getContacts: 200, 422. */
  @Get('contacts')
  list(@SignedIn() user: SessionUser, @Query() dto: ListContactsDto): Promise<ContactPage> {
    return this.contacts.list(user.userId, dto)
  }

  /** postContacts: 201, 404, 409, 422. */
  @Post('contacts')
  sendRequest(@SignedIn() user: SessionUser, @Body() dto: SendContactRequestDto): Promise<ContactRequest> {
    return this.contacts.sendRequest(user.userId, dto.userId)
  }

  /** deleteContactsByContactUserId: 204, 404, 422. */
  @Delete('contacts/:contactUserId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@SignedIn() user: SessionUser, @Param('contactUserId', ContactUserId) otherId: string): Promise<void> {
    return this.contacts.removeContact(user.userId, otherId)
  }

  /** getContactsRequests: 200, 422. */
  @Get('contacts/requests')
  listRequests(@SignedIn() user: SessionUser, @Query() dto: ListContactRequestsDto): Promise<ContactRequestPage> {
    return this.contacts.listRequests(user.userId, dto.direction, dto.cursor)
  }

  /** acceptRequest: 200, 404, 422. */
  @Post('contacts/requests/:contactUserId/accept')
  @HttpCode(HttpStatus.OK)
  accept(@SignedIn() user: SessionUser, @Param('contactUserId', ContactUserId) otherId: string): Promise<Contact> {
    return this.contacts.acceptRequest(user.userId, otherId)
  }

  /** declineRequest: 204, 404, 422. */
  @Post('contacts/requests/:contactUserId/decline')
  @HttpCode(HttpStatus.NO_CONTENT)
  decline(@SignedIn() user: SessionUser, @Param('contactUserId', ContactUserId) otherId: string): Promise<void> {
    return this.contacts.declineRequest(user.userId, otherId)
  }

  /** cancelRequest: 204, 404, 422. */
  @Delete('contacts/requests/:contactUserId')
  @HttpCode(HttpStatus.NO_CONTENT)
  cancel(@SignedIn() user: SessionUser, @Param('contactUserId', ContactUserId) otherId: string): Promise<void> {
    return this.contacts.cancelRequest(user.userId, otherId)
  }
}
