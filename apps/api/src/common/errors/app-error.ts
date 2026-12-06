import { HttpException, HttpStatus } from '@nestjs/common'
import type { ErrorCode } from '@evalune/contracts'

export interface ErrorBody {
  code: string
  message: string
  fieldErrors?: Record<string, string[]>
}

/**
 * Nest HttpException with a body of `{ code, message, fieldErrors? }`.
*/
export class AppError extends HttpException {
  readonly headers?: Record<string, string>

  constructor(
    status: HttpStatus,
    code: ErrorCode,
    message: string,
    extras: { fieldErrors?: Record<string, string[]>; headers?: Record<string, string> } = {},
  ) {
    const body: ErrorBody = extras.fieldErrors ? { code, message, fieldErrors: extras.fieldErrors } : { code, message }
    super(body, status)
    this.headers = extras.headers
  }
}
