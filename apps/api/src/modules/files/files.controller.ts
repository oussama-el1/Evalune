import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import type { Response } from 'express'
import type { FileInfo } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { AuthContext } from '../access-control/auth-context'
import { Public } from '../access-control/decorators/public.decorator'
import { CurrentAuth, CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { UploadFileDto } from './dto/upload-file.dto'
import { MAX_UPLOAD_BYTES } from './file-rules'
import { FilesService } from './files.service'
import { UploadErrorsInterceptor } from './upload-errors.interceptor'

const uploadInterceptor = FileInterceptor('file', {
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 1, parts: 2 },
  defParamCharset: 'utf8',
})

const FileId = new ParseUUIDPipe({ exceptionFactory: () => new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'File not found.') })

@Controller('files')
export class FilesController {
  private readonly logger = new Logger(FilesController.name)

  constructor(private readonly files: FilesService) {}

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

  @Get(':fileId')
  getInfo(@CurrentUser() user: SessionUser, @Param('fileId', FileId) fileId: string): Promise<FileInfo> {
    return this.files.getInfo(user.userId, fileId)
  }

  @Delete(':fileId')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(@CurrentUser() user: SessionUser, @Param('fileId', FileId) fileId: string): Promise<void> {
    return this.files.delete(user.userId, fileId)
  }

  @Public()
  @Get(':fileId/content')
  async content(
    @Param('fileId', FileId) fileId: string,
    @Query('exp') exp: string | undefined,
    @Query('sig') sig: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.files.content(fileId, exp, sig)
    const inline = file.mimeType.startsWith('image/')
    res.set({
      'Cache-Control': `private, max-age=${file.cacheSeconds}`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
    })
    return new StreamableFile(file.stream, {
      type: file.mimeType,
      length: file.sizeBytes,
      disposition: inline ? 'inline' : attachment(file.originalName),
    }).setErrorHandler((error, response) => {
      this.logger.error(`Reading file ${fileId} failed while sending it`, error.stack)
      response.end()
    })
  }
}

function attachment(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, '_')
  const encodeRfc5987 = (text: string) =>
    encodeURIComponent(text).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeRfc5987(name)}`
}
