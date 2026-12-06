import { HttpStatus } from '@nestjs/common'
import { AppError } from '../../../common/errors/app-error'

export interface ContactsCursor {
  name: string
  id: string
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export function encodeContactsCursor(cursor: ContactsCursor): string {
  return Buffer.from(JSON.stringify([cursor.name, cursor.id])).toString('base64url')
}

export function decodeContactsCursor(text: string): ContactsCursor {
  const value = parseJson(Buffer.from(text, 'base64url').toString('utf8'))
  if (!Array.isArray(value) || value.length !== 2) throw invalidCursor()
  const [name, id] = value as unknown[]
  if (typeof name !== 'string' || typeof id !== 'string' || !UUID.test(id)) throw invalidCursor()
  return { name, id }
}

export function encodeRequestsCursor(rowId: string): string {
  return Buffer.from(rowId).toString('base64url')
}

export function decodeRequestsCursor(text: string): string {
  const id = Buffer.from(text, 'base64url').toString('utf8')
  if (!UUID.test(id)) throw invalidCursor()
  return id
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw invalidCursor()
  }
}

function invalidCursor(): AppError {
  const message = 'This page link is not valid. Reload the list.'
  return new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', message, {
    fieldErrors: { cursor: [message] },
  })
}
