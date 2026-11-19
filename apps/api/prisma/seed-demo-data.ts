import 'dotenv/config'
import * as argon2 from 'argon2'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

const HASH_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const

async function main() {
  console.log('Seeding rich demo data (organizations, users, exams)...')
  const defaultPassword = 'Evalune2026Demo!'
  const passwordHash = await argon2.hash(defaultPassword, HASH_OPTIONS)
  const now = new Date()

  // Helper to upsert a user
  async function upsertUser(email: string, name: string, role: 'admin' | 'teacher' | 'student') {
    return prisma.user.upsert({
      where: { email },
      update: { role, passwordHash, status: 'active', emailVerifiedAt: now, onboardedAt: now },
      create: {
        email,
        name,
        role,
        passwordHash,
        status: 'active',
        emailVerifiedAt: now,
        onboardedAt: now,
      },
    })
  }

  // 1. Users
  const admin = await upsertUser('admin@evalune.test', 'Priya Raman (Admin)', 'admin')
  const amara = await upsertUser('amara.okafor@northfield.test', 'Dr. Amara Okafor', 'teacher')
  const jonas = await upsertUser('jonas.lindqvist@northfield.test', 'Jonas Lindqvist', 'teacher')
  const sophie = await upsertUser('sophie.martin@42paris.test', 'Sophie Martin', 'teacher')
  const carlos = await upsertUser('carlos.mendez@tech.test', 'Prof. Carlos Mendez', 'teacher')

  const students = await Promise.all([
    upsertUser('lea.moreau@student.test', 'Léa Moreau', 'student'),
    upsertUser('tomas.rivera@student.test', 'Tomás Rivera', 'student'),
    upsertUser('hana.sato@student.test', 'Hana Sato', 'student'),
    upsertUser('kwame.mensah@student.test', 'Kwame Mensah', 'student'),
    upsertUser('ingrid.halvorsen@student.test', 'Ingrid Halvorsen', 'student'),
  ])

  // Helper to create an organization if not exists
  async function upsertOrg(
    name: string,
    ownerId: string,
    memberIds: string[] = [],
    examTitles: { title: string; status: 'draft' | 'published' | 'open' }[] = []
  ) {
    let org = await prisma.organization.findFirst({ where: { name, deletedAt: null } })
    if (!org) {
      org = await prisma.organization.create({
        data: {
          name,
          status: 'active',
        },
      })
    }

    // Owner membership
    await prisma.membership.upsert({
      where: { organizationId_userId: { organizationId: org.id, userId: ownerId } },
      update: { role: 'owner' },
      create: { organizationId: org.id, userId: ownerId, role: 'owner' },
    })

    // Member memberships
    for (const memId of memberIds) {
      await prisma.membership.upsert({
        where: { organizationId_userId: { organizationId: org.id, userId: memId } },
        update: { role: 'member' },
        create: { organizationId: org.id, userId: memId, role: 'member' },
      })
    }

    // Exams
    for (const ex of examTitles) {
      const existingExam = await prisma.exam.findFirst({
        where: { organizationId: org.id, title: ex.title },
      })
      if (!existingExam) {
        await prisma.exam.create({
          data: {
            organizationId: org.id,
            ownerId,
            title: ex.title,
            status: ex.status,
            type: 'remote',
            durationMinutes: 90,
            shuffleQuestions: true,
            shuffleOptions: true,
          },
        })
      }
    }

    return org
  }

  // 2. Organizations
  const org1 = await upsertOrg(
    'Northfield Demo University',
    amara.id,
    [jonas.id],
    [
      { title: 'CS101: Introduction to Computer Systems', status: 'open' },
      { title: 'BIO202: Cell Biology Midterm', status: 'published' },
      { title: 'CHEM105: Organic Chemistry Quiz', status: 'draft' },
    ]
  )

  const org2 = await upsertOrg(
    'École 42 Paris',
    sophie.id,
    [],
    [
      { title: '42 C Piscine Exam 01', status: 'open' },
      { title: 'Algorithms & Data Structures Level 3', status: 'published' },
    ]
  )

  const org3 = await upsertOrg(
    'Metropolitan Tech Institute',
    carlos.id,
    [amara.id],
    [
      { title: 'DATA300: Machine Learning Final', status: 'published' },
      { title: 'ENG101: Engineering Mechanics', status: 'open' },
    ]
  )

  const org4 = await upsertOrg(
    'Global AI & Data Academy',
    amara.id,
    [carlos.id, jonas.id],
    [
      { title: 'AI Ethics & Governance 2026', status: 'published' },
    ]
  )

  console.log('\n✅ Demo data seeded successfully!')
  console.log('Organizations created:')
  console.log('  1. Northfield Demo University (Owner: Dr. Amara Okafor, 3 exams)')
  console.log('  2. École 42 Paris (Owner: Sophie Martin, 2 exams)')
  console.log('  3. Metropolitan Tech Institute (Owner: Prof. Carlos Mendez, 2 exams)')
  console.log('  4. Global AI & Data Academy (Owner: Dr. Amara Okafor, 1 exam)')
  console.log('\nUsers ready to sign in with password: ' + defaultPassword)
  console.log('  - Admin:   admin@evalune.test')
  console.log('  - Teacher: amara.okafor@northfield.test')
  console.log('  - Student: lea.moreau@student.test')
}

main()
  .catch((e) => {
    console.error('Error seeding demo data:', e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
