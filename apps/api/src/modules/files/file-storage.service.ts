import { Injectable, Logger, type OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createReadStream, type ReadStream } from 'node:fs'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import type { UploadPurpose } from '@evalune/contracts'
import type { AllowedExtension, GeneratedExtension, GeneratedPurpose } from './file-rules'

/** File name format: `<purpose>/<yyyy>/<mm>/<uuid>.<ext>` */
const STORAGE_KEY = /^[a-z_]+\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.[a-z0-9]+$/

@Injectable()
export class FileStorage implements OnModuleInit {
  private readonly logger = new Logger(FileStorage.name)
  private readonly root: string

  constructor(config: ConfigService) {
    this.root = resolve(config.get<string>('UPLOADS_DIR') ?? 'uploads')
  }

  async onModuleInit(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o700 })
  }

  newKey(
    purpose: UploadPurpose | GeneratedPurpose,
    extension: AllowedExtension | GeneratedExtension | 'webp',
    now = new Date(),
  ): string {
    const month = String(now.getUTCMonth() + 1).padStart(2, '0')
    return `${purpose}/${now.getUTCFullYear()}/${month}/${randomUUID()}.${extension}`
  }

  async write(key: string, data: Uint8Array): Promise<void> {
    const path = this.pathOf(key)
    const temporary = `${path}.${randomUUID()}.tmp`
    await mkdir(dirname(path), { recursive: true, mode: 0o700 })
    try {
      await writeFile(temporary, data, { flag: 'wx', mode: 0o600 })
      await rename(temporary, path)
    } catch (error) {
      await rm(temporary, { force: true })
      throw error
    }
  }

  async openStream(key: string): Promise<ReadStream> {
    const stream = createReadStream(this.pathOf(key))
    await once(stream, 'open')
    return stream
  }

  async remove(key: string): Promise<void> {
    try {
      await rm(this.pathOf(key), { force: true })
    } catch (error) {
      this.logger.error(`Could not delete stored file ${key}`, error instanceof Error ? error.stack : error)
    }
  }

  private pathOf(key: string): string {
    if (!STORAGE_KEY.test(key)) throw new Error(`Invalid storage key: ${key}`)
    const path = join(this.root, key)
    if (!path.startsWith(this.root + sep)) throw new Error(`Storage key outside the uploads folder: ${key}`)
    return path
  }
}
