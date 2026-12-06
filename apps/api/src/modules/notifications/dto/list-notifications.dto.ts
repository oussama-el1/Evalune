import { Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator'
import type { NotificationFilter } from '@evalune/contracts'
import { MAX_PAGE_SIZE } from '../notifications.service'

const FILTERS: NotificationFilter[] = ['all', 'unread', 'alerts', 'updates']

export class ListNotificationsDto {
  @IsOptional()
  @IsIn(FILTERS, { message: `Choose one of: ${FILTERS.join(', ')}.` })
  filter?: NotificationFilter

  @IsOptional()
  @IsString()
  @MaxLength(200, { message: 'This page link is not valid. Reload the list.' })
  cursor?: string

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: `Use a whole number from 1 to ${MAX_PAGE_SIZE}.` })
  @Min(1, { message: `Use a whole number from 1 to ${MAX_PAGE_SIZE}.` })
  @Max(MAX_PAGE_SIZE, { message: `Use a whole number from 1 to ${MAX_PAGE_SIZE}.` })
  limit?: number
}
