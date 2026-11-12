import { HttpStatus, Injectable } from '@nestjs/common'
import { createHash } from 'node:crypto'
import type { FileInfo, UploadPurpose } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { PrismaService } from '../../prisma/prisma.service'
import type { AuthContext } from '../access-control/auth-context'
import { FileInspector } from './file-inspector.service'
import { canUpload, extensionOf, isAllowedExtension, UploadRules } from './file-rules'
import { FileStorage } from './file-storage.service'
import { fileInfoSelect, toFileInfo } from './files.mapper'

const PURPOSE_LABEL: Record<UploadPurpose, string> = {
  avatar: 'an avatar',
  question_image: 'a question image',
  import_file: 'an import file',
}

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorage,
    private readonly inspector: FileInspector,
  ) {}

  /** postFiles: check who, size, name, content; then disk first, row second (decision F-f). */
  async upload(auth: AuthContext, purpose: UploadPurpose, file: Express.Multer.File): Promise<FileInfo> {
    if (!canUpload(auth.role, purpose)) {
      throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', `Your account can't upload ${PURPOSE_LABEL[purpose]}.`)
    }
    const rules = UploadRules[purpose]
    if (file.size > rules.maxBytes) {
      throw new AppError(HttpStatus.PAYLOAD_TOO_LARGE, 'FILE_TOO_LARGE',
        `This file is ${megabytes(file.size)} MB. The limit for ${PURPOSE_LABEL[purpose]} is ${megabytes(rules.maxBytes)} MB.`)
    }
    if (file.size === 0) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'The file is empty.', {
        fieldErrors: { file: ['The file is empty.'] },
      })
    }
    const extension = extensionOf(file.originalname)
    if (!extension || !isAllowedExtension(purpose, extension)) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'FILE_TYPE_NOT_ALLOWED',
        `Use a ${rules.extensions.map((e) => '.' + e).join(', ')} file.`)
    }

    const inspected = await this.inspector.inspect(purpose, extension, file.buffer)
    const storageKey = this.storage.newKey(purpose, inspected.extension)
    await this.storage.write(storageKey, inspected.data)
    try {
      const row = await this.prisma.file.create({
        data: {
          ownerId: auth.userId,
          purpose,
          originalName: displayName(file.originalname),
          mimeType: inspected.mimeType,
          sizeBytes: inspected.data.length,
          storageKey,
          checksumSha256: createHash('sha256').update(inspected.data).digest('hex'),
        },
        select: fileInfoSelect,
      })
      return toFileInfo(row)
    } catch (error) {
      await this.storage.remove(storageKey)
      throw error
    }
  }
}

function megabytes(bytes: number): string {
  return (bytes / 1_048_576).toFixed(1).replace(/\.0$/, '')
}

function displayName(name: string): string {
  const clean = name.normalize('NFC').trim()
  return [...clean].length <= 255 ? clean : [...clean].slice(-255).join('')
}
