import { createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto'
import { HttpStatus, Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { AppError } from '../../common/errors/app-error'
import { REDIS_CLIENT, type RedisClient } from '../../redis/redis.constants'

const FORMAT = 'v1'
const ORDER = 'c-asc-v1'
const TTL_SECONDS = 15 * 60
const KEY_PREFIX = 'questions:tag-cursor:v1:'
const PURPOSE = 'evalune/questions/tag-cursor/v1'
const TOKEN = /^v1\.([A-Za-z0-9_-]{32})\.([0-9]{13})\.([A-Za-z0-9_-]{43})$/
export const QUESTION_TAG_CURSOR_MAX_LENGTH = 93

type CursorScope = {
  ownerId: string
  organizationId: string
  q: string
  limit: number
}

type CursorState = CursorScope & {
  format: typeof FORMAT
  order: typeof ORDER
  expiresAt: number
  lastTag: string
}

@Injectable()
export class QuestionTagCursor {
  private readonly keys: Buffer[]

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
    @Inject(ConfigService) config: ConfigService,
  ) {
    const production = config.get<string>('NODE_ENV') === 'production'
    this.keys = config.getOrThrow<string>('SESSION_SECRET').split(',').map((value) => {
      const secret = value.trim()
      if (secret.length === 0) {
        throw new Error('SESSION_SECRET: question tag cursor signing secrets must not be empty.')
      }
      if (production && secret.length < 32) {
        throw new Error('SESSION_SECRET: each question tag cursor signing secret must be at least 32 characters in production.')
      }
      return Buffer.from(hkdfSync('sha256', secret, 'evalune/hkdf/v1', PURPOSE, 32))
    })
  }

  async issue(scope: CursorScope, lastTag: string): Promise<string> {
    const id = randomBytes(24).toString('base64url')
    const expiresAt = Date.now() + TTL_SECONDS * 1_000
    const body = `${FORMAT}.${id}.${expiresAt}`
    const signature = sign(this.keys[0], body, scope).toString('base64url')
    const state: CursorState = { ...scope, format: FORMAT, order: ORDER, expiresAt, lastTag }
    const stored = await this.redis.set(KEY_PREFIX + id, JSON.stringify(state), { EX: TTL_SECONDS, NX: true })
    if (stored !== 'OK') throw new Error('Could not store the question tag cursor.')
    return `${body}.${signature}`
  }

  async read(token: string, scope: CursorScope): Promise<string> {
    const match = token.length <= QUESTION_TAG_CURSOR_MAX_LENGTH ? TOKEN.exec(token) : null
    if (!match) throw invalidCursor()
    const [, id, timestamp, encodedSignature] = match
    const signature = Buffer.from(encodedSignature, 'base64url')
    if (signature.toString('base64url') !== encodedSignature) throw invalidCursor()

    const body = `${FORMAT}.${id}.${timestamp}`
    if (!this.keys.some((key) => timingSafeEqual(signature, sign(key, body, scope)))) throw invalidCursor()
    const expiresAt = Number(timestamp)
    if (Date.now() >= expiresAt) throw expiredCursor()

    const stored = await this.redis.get(KEY_PREFIX + id)
    if (Date.now() >= expiresAt) throw expiredCursor()
    if (stored === null) throw invalidCursor()
    const state = parseState(stored)
    if (!state || state.format !== FORMAT || state.order !== ORDER || state.expiresAt !== expiresAt ||
      state.ownerId !== scope.ownerId || state.organizationId !== scope.organizationId ||
      state.q !== scope.q || state.limit !== scope.limit || typeof state.lastTag !== 'string' ||
      state.lastTag.includes('\0')) {
      throw invalidCursor()
    }
    return state.lastTag
  }
}

function sign(key: Buffer, body: string, scope: CursorScope): Buffer {
  return createHmac('sha256', key)
    .update(JSON.stringify([PURPOSE, ORDER, body, scope.ownerId, scope.organizationId, scope.q, scope.limit]))
    .digest()
}

function parseState(stored: string): Partial<CursorState> | null {
  try {
    const state: Partial<CursorState> | null = JSON.parse(stored)
    return state
  } catch {
    return null
  }
}

function invalidCursor(): AppError {
  return new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Invalid question tag cursor.', {
    fieldErrors: { cursor: ['Use a valid cursor for this search and limit.'] },
  })
}

function expiredCursor(): AppError {
  return new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'TAG_CURSOR_EXPIRED', 'Question tag cursor expired.', {
    fieldErrors: { cursor: ['Restart tag discovery from the first page.'] },
  })
}
