import { HttpStatus, type ArgumentMetadata, type PipeTransform } from '@nestjs/common'
import { AppError } from '../errors/app-error'

const NUL = '\u0000'
const MESSAGE = 'Remove the invalid character (NUL) from this text.'

/**
 * PostgreSQL cannot store a NUL character in text, so a request carrying one failed with a 500.
 * Runs before validation on every body, query, route parameter and uploaded file name.
 */
export class RejectNulPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    const path = findNul(value, metadata.data ?? '')
    if (path === null) return value

    throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
      fieldErrors: { [path || metadata.type]: [MESSAGE] },
    })
  }
}

/** The dotted path of the first text holding a NUL (`options.0.text`), or null. */
function findNul(value: unknown, path: string): string | null {
  if (typeof value === 'string') return value.includes(NUL) ? path : null
  if (Array.isArray(value)) return findInEntries(value.entries(), path)
  if (isPlainObject(value)) return findInEntries(Object.entries(value), path)
  return null
}

function findInEntries(entries: Iterable<[string | number, unknown]>, path: string): string | null {
  for (const [key, child] of entries) {
    const childPath = path ? `${path}.${key}` : String(key)
    if (String(key).includes(NUL)) return childPath
    const found = findNul(child, childPath)
    if (found !== null) return found
  }
  return null
}

// Parsed JSON, query strings and upload metadata only: never a request, buffer or class instance.
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}
