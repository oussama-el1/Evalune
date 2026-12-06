import { IsIn } from 'class-validator'
import type { UploadFileRequest, UploadPurpose } from '@evalune/contracts'
import { UPLOAD_PURPOSES } from '../file-rules'

export class UploadFileDto implements UploadFileRequest {
  @IsIn(UPLOAD_PURPOSES, { message: `Choose what the file is for: ${UPLOAD_PURPOSES.join(', ')}.` })
  purpose!: UploadPurpose
}
