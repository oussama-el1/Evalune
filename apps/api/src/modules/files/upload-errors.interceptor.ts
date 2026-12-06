import { HttpStatus, Injectable, PayloadTooLargeException, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common'
import { catchError, type Observable } from 'rxjs'
import { AppError } from '../../common/errors/app-error'
import { MAX_UPLOAD_BYTES } from './file-rules'

@Injectable()
export class UploadErrorsInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((error: unknown) => {
        if (error instanceof PayloadTooLargeException) {
          throw new AppError(HttpStatus.PAYLOAD_TOO_LARGE, 'FILE_TOO_LARGE',
            `Files can be at most ${MAX_UPLOAD_BYTES / 1_048_576} MB.`)
        }
        throw error
      }),
    )
  }
}
