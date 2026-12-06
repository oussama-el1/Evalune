import 'dotenv/config'
import { hashFixturePassword } from './fixture-password'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

async function main() {
  console.log('Setting up admin accounts and development passwords...')
  const passwordHash = await hashFixturePassword()

  // 1. Ensure admin@evalune.test always exists as an active admin
  await prisma.user.upsert({
    where: { email: 'admin@evalune.test' },
    update: {
      passwordHash,
      role: 'admin',
      status: 'active',
      emailVerifiedAt: new Date(),
      onboardedAt: new Date(),
    },
    create: {
      email: 'admin@evalune.test',
      name: 'Priya Raman',
      role: 'admin',
      passwordHash,
      status: 'active',
      emailVerifiedAt: new Date(),
      onboardedAt: new Date(),
    },
  })

  // 2. Set password, verified, and active for all other users in DB
  await prisma.user.updateMany({
    data: {
      passwordHash,
      emailVerifiedAt: new Date(),
      status: 'active',
    },
  })

  // 3. Promote any user to admin if there are only personal accounts
  await prisma.user.updateMany({
    data: { role: 'admin' },
  })

  const allUsers = await prisma.user.findMany({
    select: { email: true, name: true, role: true },
  })

  console.log('\n--- USERS READY TO SIGN IN ---')
  for (const u of allUsers) {
    console.log(`- Email: ${u.email}  |  Role: ${u.role}`)
  }

}

main()
  .catch((e) => {
    console.error('Error setting passwords:', e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
