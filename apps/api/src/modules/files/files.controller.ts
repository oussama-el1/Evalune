import { Body, Controller, HttpStatus, Post, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import type { FileInfo } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { AuthContext } from '../access-control/auth-context'
import { CurrentAuth } from '../auth/session/current-user.decorator'
import { UploadFileDto } from './dto/upload-file.dto'
import { MAX_UPLOAD_BYTES } from './file-rules'
import { FilesService } from './files.service'
import { UploadErrorsInterceptor } from './upload-errors.interceptor'

const uploadInterceptor = FileInterceptor('file', {
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 1, parts: 2 },
  defParamCharset: 'utf8',
})

@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  /**
   * Uploads a file to the server.
   */
  @Post()
  @UseInterceptors(UploadErrorsInterceptor, uploadInterceptor)
  upload(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: UploadFileDto,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<FileInfo> {
    if (!file) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Choose a file to upload.', {
        fieldErrors: { file: ['Choose a file to upload.'] },
      })
    }
    return this.files.upload(auth, dto.purpose, file)
  }
}
