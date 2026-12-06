import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express'
import type { Express, Request } from 'express'

/** Up to 200 questions can pass Express's default 100 KB JSON limit, so this route alone accepts 2 MB. */
export function registerImportSaveBodyParser(app: NestExpressApplication, prefix: string): void {
  const parser = new ExpressAdapter()
  parser.useBodyParser('json', false, {
    limit: '2mb',
    type: (incoming) => {
      const request = incoming as Request
      return request.method === 'POST' && /^\/exams\/[^/]+\/import-questions\/?$/.test(request.path)
        && Boolean(request.is('application/json'))
    },
  })
  const express = app.getHttpAdapter().getInstance() as Express
  express.use(`/${prefix}`, parser.getInstance() as Express)
}
