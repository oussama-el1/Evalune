import { HttpStatus, Injectable, ParseUUIDPipe } from '@nestjs/common'
import { AppError } from '../errors/app-error'

@Injectable()
export class ParseUuidPipe extends ParseUUIDPipe {
  constructor() {
    super({
      exceptionFactory: () =>
        new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Invalid ID format.'),
    })
  }
}
