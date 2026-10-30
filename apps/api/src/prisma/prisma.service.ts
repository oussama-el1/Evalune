import { Injectable, OnModuleInit } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client'

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  constructor(config: ConfigService) {
    // Prisma 7 reaches Postgres through the `pg` driver (a driver adapter). `pg` waits forever for a
    // connection by default, so keep the 5 s limit Prisma 6 had.
    const adapter = new PrismaPg({
      connectionString: config.getOrThrow<string>('DATABASE_URL'),
      connectionTimeoutMillis: 5_000,
    })
    super({ adapter })
  }

  async onModuleInit() {
    await this.$connect()
  }
}
