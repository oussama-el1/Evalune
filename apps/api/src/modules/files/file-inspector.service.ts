import { HttpStatus, Injectable } from '@nestjs/common'
import { loadEsm } from 'load-esm'
import sharp from 'sharp'
import type { FileTypeResult } from 'file-type'
import type { AVATAR_MIN_PIXELS as ContractAvatarMinPixels, UploadPurpose } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { EXPECTED_CONTENT, UploadRules, type AllowedExtension } from './file-rules'

export const AVATAR_MIN_PIXELS = 256 satisfies typeof ContractAvatarMinPixels
const AVATAR_SIZE = 512
const QUESTION_IMAGE_MAX_SIDE = 2000
const MAX_INPUT_PIXELS = 40_000_000

export interface InspectedFile {
  data: Buffer
  mimeType: string
  extension: AllowedExtension
}

type DetectType = (buffer: Uint8Array) => Promise<FileTypeResult | undefined>

/** A service to inspect uploaded files, check their type and purpose, and resize images. */
@Injectable()
export class FileInspector {
  private detectType?: Promise<DetectType>

  async inspect(purpose: UploadPurpose, extension: AllowedExtension, buffer: Buffer): Promise<InspectedFile> {
    const detected = await (await this.detector())(buffer)
    const expected = EXPECTED_CONTENT[extension]

    if (expected === null) return this.csv(buffer, detected)
    if (detected?.mime !== expected) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'FILE_TYPE_NOT_ALLOWED', `This file isn't a real .${extension} file.`)
    }
    if (expected.startsWith('image/')) return this.image(purpose, buffer)
    return { data: buffer, mimeType: expected, extension }
  }


  async inspectAvatar(buffer: Buffer): Promise<InspectedFile> {
    const detected = await (await this.detector())(buffer)
    const extension = UploadRules.avatar.extensions.find((candidate) => EXPECTED_CONTENT[candidate] === detected?.mime)
    if (!extension) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'FILE_TYPE_NOT_ALLOWED', `A picture of type ${detected?.mime ?? 'unknown'}.`)
    }
    return this.inspect('avatar', extension, buffer)
  }

  private detector(): Promise<DetectType> {
    this.detectType ??= loadEsm<{ fileTypeFromBuffer: DetectType }>('file-type').then((m) => m.fileTypeFromBuffer)
    return this.detectType
  }

  private async image(purpose: UploadPurpose, buffer: Buffer): Promise<InspectedFile> {
    const options = { limitInputPixels: MAX_INPUT_PIXELS }
    try {
      const { width, height } = (await sharp(buffer, options).metadata()).autoOrient
      if (purpose === 'avatar' && Math.min(width, height) < AVATAR_MIN_PIXELS) {
        throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'IMAGE_TOO_SMALL',
          `Use an image at least ${AVATAR_MIN_PIXELS}×${AVATAR_MIN_PIXELS} pixels (this one is ${width}×${height}).`)
      }
      const pipeline = sharp(buffer, options).autoOrient()
      if (purpose === 'avatar') pipeline.resize(AVATAR_SIZE, AVATAR_SIZE, { fit: 'cover' }) 
      else pipeline.resize(QUESTION_IMAGE_MAX_SIDE, QUESTION_IMAGE_MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
      const data = await pipeline.webp({ quality: 80 }).toBuffer()
      return { data, mimeType: 'image/webp', extension: 'webp' }
    } catch (error) {
      if (error instanceof AppError) throw error
      const tooBig = error instanceof Error && error.message.includes('pixel limit')
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'FILE_UNREADABLE', tooBig
        ? `This image has too many pixels (the limit is ${MAX_INPUT_PIXELS / 1_000_000} megapixels).`
        : "This image can't be read. It may be damaged.")
    }
  }

  private csv(buffer: Buffer, detected: FileTypeResult | undefined): InspectedFile {
    const unreadable = () =>
      new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'FILE_UNREADABLE', 'Save the CSV as UTF-8 text and try again.')
    if (detected) { 
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'FILE_TYPE_NOT_ALLOWED', "This file isn't a real .csv file.")
    }
    if (buffer.includes(0)) throw unreadable()
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(buffer)
    } catch {
      throw unreadable()
    }
    return { data: buffer, mimeType: 'text/csv', extension: 'csv' }
  }
}
