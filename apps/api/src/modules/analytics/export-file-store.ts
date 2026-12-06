// Owner: Member 3
// US-40: where an export's bytes are saved (decision G6: a `File` with purpose `export`, owned by the person who
// asked). In production this is `FilesService` (Member 1); the tests plug in a fake.
import type { Prisma } from '../../generated/prisma/client'

export const EXPORT_FILE_STORE = Symbol('EXPORT_FILE_STORE')

/** The part of `FilesService` the export job needs (docs/architecture.md, files). */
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
