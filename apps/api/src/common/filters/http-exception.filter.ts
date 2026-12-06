import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common'
import type { Response } from 'express'
import { AppError, type ErrorBody } from '../errors/app-error'

/** Maps HTTP status codes to error codes. */
const CODE_OVERRIDES: Partial<Record<number, string>> = {
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHENTICATED',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'VALIDATION_FAILED',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'INTERNAL_ERROR',
}

const INTERNAL_ERROR: ErrorBody = { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.' }

/**
 * Catches every error thrown while handling an HTTP request and answers `{ code, message }`.
 * - AppError: its body as is.
 * - Nest built-ins (NotFoundException, …): code from the status (404 → NOT_FOUND), their message.
 * - Errors from Express middleware (bad JSON, body too large): same, from their `status`.
 * - Anything else is a bug: logged with its stack, answered 500 without any detail.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name)

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>()
    const { status, body } = this.toErrorResponse(exception)
    if (status >= 500) this.logger.error(exception instanceof Error ? exception.stack : exception)
    if (exception instanceof AppError && exception.headers) response.set(exception.headers)
    response.status(status).json(body)
  }

  private toErrorResponse(exception: unknown): { status: number; body: ErrorBody } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus()
      return { status, body: this.bodyFromHttpException(status, exception.getResponse()) }
    }
    const status = clientErrorStatus(exception)
    if (status) return { status, body: { code: codeFor(status), message: (exception as Error).message } }
    return { status: HttpStatus.INTERNAL_SERVER_ERROR, body: INTERNAL_ERROR }
  }

  private bodyFromHttpException(status: number, response: string | object): ErrorBody {
    if (typeof response === 'string') return { code: codeFor(status), message: response }
    const { code, message, fieldErrors } = response as Partial<ErrorBody> & { message?: string | string[] }
    return {
      code: typeof code === 'string' ? code : codeFor(status),
      message: Array.isArray(message) ? message.join('; ') : (message ?? HttpStatus[status] ?? 'Error'),
      ...(fieldErrors && { fieldErrors }),
    }
  }
}

function codeFor(status: number): string {
  return CODE_OVERRIDES[status] ?? HttpStatus[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'ERROR') // 
}

/**
 * Express middleware body-parser errors (bad JSON, body too large).
 * status: HttpStatus (400, 429, …) 
 * expose: true/false (means the error is safe to expose to the client)
 */
function clientErrorStatus(exception: unknown): number | undefined {
  if (typeof exception !== 'object' || exception === null) return undefined
  const { status, expose } = exception as { status?: unknown; expose?: unknown }
  return typeof status === 'number' && status >= 400 && status < 500 && expose === true ? status : undefined
}
