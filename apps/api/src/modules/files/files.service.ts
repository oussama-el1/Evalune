import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import { createHash } from 'node:crypto'
import type { ReadStream } from 'node:fs'
import type { FileInfo, UploadPurpose } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { Prisma } from '../../generated/prisma/client'
import { isForeignKeyViolation } from '../../prisma/prisma-errors'
import { PrismaService } from '../../prisma/prisma.service'
import type { AuthContext } from '../access-control/auth-context'
import { FileInspector, type InspectedFile } from './file-inspector.service'
import { FileLinks } from './file-links.service'
import { canUpload, extensionOf, isAllowedExtension, isGeneratedExtension, needsOwnerSession, UploadRules, type GeneratedPurpose } from './file-rules'
import { FileStorage } from './file-storage.service'
import { fileInfoSelect, toFileInfo } from './files.mapper'

export interface UsableFile {
  id: string
  mimeType: string
  sizeBytes: number
  originalName: string
}

export interface FileContent {
  stream: ReadStream
  mimeType: string
  sizeBytes: number
  originalName: string
  cacheSeconds: number
}

const PURPOSE_LABEL: Record<UploadPurpose, string> = {
  avatar: 'an avatar',
  question_image: 'a question image',
  import_file: 'an import file',
}

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorage,
    private readonly inspector: FileInspector,
    private readonly links: FileLinks,
  ) {}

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
    const row = await this.save(auth.userId, purpose, displayName(file.originalname), inspected)
    return toFileInfo(row, this.links.url(row.id))
  }

  async importAvatar(ownerId: string, bytes: Buffer, originalName: string): Promise<string> {
    if (bytes.length === 0 || bytes.length > UploadRules.avatar.maxBytes) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'FILE_TOO_LARGE', `The picture is ${bytes.length} bytes.`)
    }
    const inspected = await this.inspector.inspectAvatar(bytes)
    const row = await this.save(ownerId, 'avatar', originalName, inspected)
    return row.id
  }

  private async save(ownerId: string, purpose: UploadPurpose, originalName: string, inspected: InspectedFile) {
    const storageKey = this.storage.newKey(purpose, inspected.extension)
    await this.storage.write(storageKey, inspected.data)
    try {
      return await this.prisma.file.create({
        data: {
          ownerId,
          purpose,
          originalName,
          mimeType: inspected.mimeType,
          sizeBytes: inspected.data.length,
          storageKey,
          checksumSha256: sha256(inspected.data),
        },
        select: fileInfoSelect,
      })
    } catch (error) {
      await this.storage.remove(storageKey)
      throw error
    }
  }

  /**
   * Saves a file the app made itself (an export, G6). The row is written in the caller's transaction, so it exists
   * only if the caller's work commits too. The bytes are written first, so a row never points at missing bytes.
   */
  async createGenerated(
    tx: Prisma.TransactionClient,
    ownerId: string,
    purpose: GeneratedPurpose,
    name: string,
    mimeType: string,
    data: Buffer,
  ): Promise<{ id: string }> {
    const extension = extensionOf(name)
    if (!isGeneratedExtension(extension)) throw new Error(`Generated file name must end in .csv or .pdf: ${name}`)

    const storageKey = this.storage.newKey(purpose, extension)
    await this.storage.write(storageKey, data)
    try {
      return await tx.file.create({
        data: { ownerId, purpose, originalName: name, mimeType, sizeBytes: data.length, storageKey, checksumSha256: sha256(data) },
        select: { id: true },
      })
    } catch (error) {
      await this.storage.remove(storageKey)
      throw error
    }
  }

  async getInfo(userId: string, fileId: string): Promise<FileInfo> {
    const row = await this.prisma.file.findFirst({ where: { id: fileId, ownerId: userId }, select: fileInfoSelect })
    if (!row) throw fileNotFound()
    return toFileInfo(row, this.links.url(row.id))
  }

  async delete(userId: string, fileId: string): Promise<void> {
    const file = await this.prisma.file.findFirst({ where: { id: fileId, ownerId: userId }, select: { storageKey: true } })
    if (!file) throw fileNotFound()
    try {
      await this.prisma.file.delete({ where: { id: fileId } })
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new AppError(HttpStatus.CONFLICT, 'FILE_IN_USE', 'This file is still used. Remove it where it is used first.')
      }
      throw error
    }
    await this.storage.remove(file.storageKey)
  }

  /** `viewer` is read only for owner-only files (exports): their link alone is not enough. */
  async content(
    fileId: string,
    exp: string | undefined,
    sig: string | undefined,
    viewer: () => Promise<string | null>,
  ): Promise<FileContent> {
    const cacheSeconds = this.links.verify(fileId, exp, sig)
    if (cacheSeconds === null) {
      throw new AppError(HttpStatus.FORBIDDEN, 'FILE_LINK_INVALID', 'This file link has expired. Reload the page to get a new one.')
    }
    const file = await this.prisma.file.findUnique({
      where: { id: fileId },
      select: { storageKey: true, mimeType: true, sizeBytes: true, originalName: true, purpose: true, ownerId: true },
    })
    if (!file) throw fileNotFound()
    if (needsOwnerSession(file.purpose)) assertOwner(file.ownerId, await viewer())

    const { storageKey, purpose: _purpose, ownerId: _ownerId, ...rest } = file
    return { stream: await this.openBytes(fileId, storageKey), cacheSeconds, ...rest }
  }

  async assertUsable(fileId: string, userId: string, purpose: UploadPurpose, tx?: Prisma.TransactionClient): Promise<UsableFile> {
    const file = await (tx ?? this.prisma).file.findFirst({
      where: { id: fileId, ownerId: userId },
      select: { id: true, purpose: true, mimeType: true, sizeBytes: true, originalName: true },
    })
    if (!file) throw unusable('Upload the file first.')
    if (file.purpose !== purpose) throw unusable(`This file wasn't uploaded as ${PURPOSE_LABEL[purpose]}.`)
    const { purpose: _purpose, ...usable } = file
    return usable
  }

  getDownloadUrl(fileId: string): string {
    return this.links.url(fileId)
  }

  async openStream(fileId: string): Promise<ReadStream> {
    const file = await this.prisma.file.findUnique({ where: { id: fileId }, select: { storageKey: true } })
    if (!file) throw fileNotFound()
    return this.openBytes(fileId, file.storageKey)
  }

  private async openBytes(fileId: string, storageKey: string): Promise<ReadStream> {
    try {
      return await this.storage.openStream(storageKey)
    } catch (error) {
      this.logger.error(`File ${fileId} has a row but its bytes can't be opened`, error instanceof Error ? error.stack : error)
      throw fileNotFound()
    }
  }
}

function sha256(data: Uint8Array): string {
  return createHash('sha256').update(data).digest('hex')
}

function unusable(message: string): AppError {
  return new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', message, { fieldErrors: { fileId: [message] } })
}

function fileNotFound(): AppError {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'File not found.')
}

function assertOwner(ownerId: string, viewerId: string | null): void {
  if (viewerId === null) throw new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Sign in to download this file.')
  if (viewerId !== ownerId) throw fileNotFound()
}

function megabytes(bytes: number): string {
  return (bytes / 1_048_576).toFixed(1).replace(/\.0$/, '')
}

function displayName(name: string): string {
  const clean = name.normalize('NFC').trim()
  return [...clean].length <= 255 ? clean : [...clean].slice(-255).join('')
}
