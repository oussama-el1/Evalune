import { type CanActivate, type ExecutionContext, HttpStatus, Injectable, type RawBodyRequest } from '@nestjs/common'
import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express'
import type { Express, Request } from 'express'
import { AppError } from '../../common/errors/app-error'

export const DRAFT_EXAM_SETTINGS_PATH = 'exams/:examId'

/** Run before Nest registers its strict JSON parser. The nested parser is mounted only on PATCH. */
export function registerDraftExamPatchBodyParser(app: NestExpressApplication, prefix: string): void {
  const parser = new ExpressAdapter()
  parser.useBodyParser('json', true, {
    strict: false,
    type: (incoming) => {
      const request = incoming as Request
      return request.method === 'PATCH' && request.path === '/' && Boolean(request.is('application/json'))
    },
  })
  const express = app.getHttpAdapter().getInstance() as Express
  express.use(`/${prefix}/${DRAFT_EXAM_SETTINGS_PATH}`, parser.getInstance() as Express)
}

@Injectable()
export class DraftExamPatchBodyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RawBodyRequest<Request>>()
    const body: unknown = request.body
    // Express can parse a zero-byte JSON body as {}. Only actual JSON bytes can supply a patch.
    if (!request.rawBody?.length || body === null || typeof body !== 'object' || Array.isArray(body)) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
        fieldErrors: { body: ['Body must be a JSON object.'] },
      })
    }
    return true
  }
}
