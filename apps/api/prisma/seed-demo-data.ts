import 'dotenv/config'
import { hashFixturePassword } from './fixture-password'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

async function main() {
  console.log('Seeding rich demo data (organizations, users, exams)...')
  const passwordHash = await hashFixturePassword()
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

    // Ensure the designated owner is the single owner of this organization
    const currentOwner = await prisma.membership.findFirst({
      where: { organizationId: org.id, role: 'owner' },
    })

    if (currentOwner && currentOwner.userId !== ownerId) {
      // Demote existing owner first to avoid violating memberships_one_owner_per_organization
      await prisma.membership.update({
        where: { id: currentOwner.id },
        data: { role: 'member' },
      })
    }

    if (!currentOwner || currentOwner.userId !== ownerId) {
      const existingOwnerMembership = await prisma.membership.findUnique({
        where: { organizationId_userId: { organizationId: org.id, userId: ownerId } },
      })
      if (existingOwnerMembership) {
        await prisma.membership.update({
          where: { id: existingOwnerMembership.id },
          data: { role: 'owner' },
        })
      } else {
        await prisma.membership.create({
          data: { organizationId: org.id, userId: ownerId, role: 'owner' },
        })
      }
    }

    // Member memberships
    for (const memId of memberIds) {
      const existing = await prisma.membership.findUnique({
        where: { organizationId_userId: { organizationId: org.id, userId: memId } },
      })
      if (!existing) {
        await prisma.membership.create({
          data: { organizationId: org.id, userId: memId, role: 'member' },
        })
      } else if (existing.role !== 'member') {
        await prisma.membership.update({
          where: { id: existing.id },
          data: { role: 'member' },
        })
      }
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

  // Exam owned by admin
  const existingAdminExam = await prisma.exam.findFirst({
    where: { organizationId: org1.id, title: 'Admin Assessment: Systems Architecture' },
  })
  if (!existingAdminExam) {
    await prisma.exam.create({
      data: {
        organizationId: org1.id,
        ownerId: admin.id,
        title: 'Admin Assessment: Systems Architecture',
        status: 'draft',
        type: 'on_site',
        durationMinutes: 60,
      },
    })
  }

  console.log('\n✅ Demo data seeded successfully!')
  console.log('Organizations created:')
  console.log('  1. Northfield Demo University (Owner: Dr. Amara Okafor, 3 exams)')
  console.log('  2. École 42 Paris (Owner: Sophie Martin, 2 exams)')
  console.log('  3. Metropolitan Tech Institute (Owner: Prof. Carlos Mendez, 2 exams)')
  console.log('  4. Global AI & Data Academy (Owner: Dr. Amara Okafor, 1 exam)')
  console.log('\nDemo users ready to sign in:')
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
