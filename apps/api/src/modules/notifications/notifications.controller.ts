import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common'
import type { MarkAllReadResult, NotificationItem, NotificationPage, UnreadCount } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { ListNotificationsDto } from './dto/list-notifications.dto'
import { NotificationsService } from './notifications.service'

const NotificationId = new ParseUUIDPipe({
  exceptionFactory: () => new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Notification not found.'),
})

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: SessionUser, @Query() query: ListNotificationsDto): Promise<NotificationPage> {
    return this.notifications.list(user.userId, query)
  }

  @Get('unread-count')
  unreadCount(@CurrentUser() user: SessionUser): Promise<UnreadCount> {
    return this.notifications.unreadCount(user.userId)
  }

  @Patch(':notificationId/read')
  markRead(@CurrentUser() user: SessionUser, @Param('notificationId', NotificationId) id: string): Promise<NotificationItem> {
    return this.notifications.markRead(user.userId, id)
  }

  @Post('mark-all-read')
  @HttpCode(HttpStatus.OK)
  markAllRead(@CurrentUser() user: SessionUser): Promise<MarkAllReadResult> {
    return this.notifications.markAllRead(user.userId)
  }
}
