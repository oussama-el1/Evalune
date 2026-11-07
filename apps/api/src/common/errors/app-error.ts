import { HttpException, HttpStatus } from '@nestjs/common'

export interface ErrorBody {
  code: string
  message: string
  fieldErrors?: Record<string, string[]>
}

/**
 * Nest HttpException with a body of `{ code, message, fieldErrors? }`.
*/
export class AppError extends HttpException {
  constructor(status: HttpStatus, code: string, message: string, fieldErrors?: Record<string, string[]>) {
    const body: ErrorBody = fieldErrors ? { code, message, fieldErrors } : { code, message }
    super(body, status)
  }
}
