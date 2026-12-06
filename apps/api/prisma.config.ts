// Prisma CLI settings (Prisma 7). The CLI does not load .env files by itself, hence dotenv.
// DATABASE_URL may be missing during `prisma generate` (Docker build, fresh install): generate does
// not need it, and the migrate commands fail with a clear error when it is missing.
import 'dotenv/config'
import { defineConfig } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: { url: process.env.DATABASE_URL },
})
