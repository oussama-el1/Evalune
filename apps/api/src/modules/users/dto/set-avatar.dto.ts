import { IsUUID } from 'class-validator'
import type { SetAvatarRequest } from '@evalune/contracts'

export class SetAvatarDto implements SetAvatarRequest {
  @IsUUID('all', { message: 'Upload the file first.' })
  fileId!: string
}
