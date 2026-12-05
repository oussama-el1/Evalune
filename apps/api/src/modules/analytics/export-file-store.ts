// Owner: Member 3
// US-40: where an export's bytes are saved (decision G6: a `File` with purpose `export`, owned by the person who
// asked). The files module is Member 1's, so the save goes through this seam.
import { Injectable } from '@nestjs/common'
import type { Prisma } from '../../generated/prisma/client'

export const EXPORT_FILE_STORE = Symbol('EXPORT_FILE_STORE')

/** The part of `FilesService` the export job needs: the signature documented in docs/architecture.md (files). */
export interface ExportFileStore {
  createGenerated(
    tx: Prisma.TransactionClient,
    ownerId: string,
    purpose: 'export',
    name: string,
    mimeType: string,
    data: Buffer,
  ): Promise<{ id: string }>
}

/** Thrown while Member 1's method is missing. Not retryable: trying again cannot help. */
export class ExportStorageUnavailableError extends Error {
  readonly retryable = false
  constructor() {
    super("Saving export files isn't available yet (waiting for the files module). Your data is unchanged.")
  }
}

/**
 * TODO(Member 1, G6): `FilesService.createGenerated(tx, ownerId, 'export', name, mimeType, data)` does not exist
 * yet (checked 2026-12-05 on every branch). When it does, in analytics.module.ts replace
 *   { provide: EXPORT_FILE_STORE, useClass: PendingExportFileStore }
 * with
 *   { provide: EXPORT_FILE_STORE, useExisting: FilesService }
 * and delete this class. Until then the export job builds the file, then ends `failed` with the message above;
 * nothing is saved. The tests plug in a working store, so the whole ready path is already tested.
 */
@Injectable()
export class PendingExportFileStore implements ExportFileStore {
  async createGenerated(): Promise<{ id: string }> {
    throw new ExportStorageUnavailableError()
  }
}
