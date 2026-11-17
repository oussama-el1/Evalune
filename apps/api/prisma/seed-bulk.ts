import 'dotenv/config'
import * as argon2 from 'argon2'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient, PlatformRole, UserStatus, OrganizationStatus, MembershipRole } from '../src/generated/prisma/client'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

const FIRST_NAMES = ['Liam', 'Olivia', 'Noah', 'Emma', 'Oliver', 'Ava', 'Elijah', 'Charlotte', 'William', 'Sophia', 'James', 'Amelia', 'Benjamin', 'Isabella', 'Lucas', 'Mia', 'Henry', 'Evelyn', 'Alexander', 'Harper', 'Daniel', 'Camila', 'Matthew', 'Aria', 'David', 'Scarlett']
const LAST_NAMES = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson', 'Thomas', 'Taylor', 'Moore', 'Jackson', 'Martin', 'Lee', 'Perez', 'Thompson', 'White', 'Harris']

const UNIVERSITIES = ['Oxford', 'Cambridge', 'Stanford', 'MIT', 'Harvard', 'Caltech', 'Princeton', 'Yale', 'Columbia', 'Berkeley', 'Sorbonne', 'Tokyo', 'ETH Zurich', 'Northfield', 'Toronto', 'Heidelberg', 'Lisbon', 'Melbourne', 'UCL', 'Imperial']
const FACULTIES = ['Science', 'Engineering', 'Medicine', 'Law', 'Business', 'Arts', 'Computing', 'Humanities']

const AUDIT_ACTIONS = [
  { action: 'user.role_changed', targetType: 'user', details: { role: 'teacher', from: 'student' } },
  { action: 'user.suspended', targetType: 'user', details: { reason: 'Academic integrity policy flag' } },
  { action: 'user.restored', targetType: 'user', details: { reason: 'Appeal review approved' } },
  { action: 'user.updated', targetType: 'user', details: { note: 'Profile email verified' } },
  { action: 'user.deleted', targetType: 'user', details: { reason: 'Account deletion request' } },
  { action: 'organization.created', targetType: 'organization', details: { plan: 'enterprise' } },
  { action: 'organization.deleted', targetType: 'organization', details: { note: 'Staging environment cleanup' } },
  { action: 'exam.published', targetType: 'exam', details: { type: 'practical', duration: '90m' } },
  { action: 'exam.cancelled', targetType: 'exam', details: { reason: 'Inclement weather rescheduling' } },
]

const now = Date.now()
const randomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min
const randomDate = (daysAgoMax: number) => new Date(now - randomInt(1, daysAgoMax) * 86_400_000 - randomInt(0, 86400) * 1000)

async function main() {
  console.log('⏳ Starting 1,000-record bulk seed...')

  // Shared password hash ("Password123!") for all seeded accounts
  const passwordHash = await argon2.hash('Password123!', {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  })

  // ── 1. Create 100 Organizations ─────────────────────────────────────────────
  console.log('🏢 Creating 100 organizations...')
  const orgsData = Array.from({ length: 100 }, (_, i) => {
    const uni = UNIVERSITIES[i % UNIVERSITIES.length]
    const fac = FACULTIES[Math.floor(i / UNIVERSITIES.length) % FACULTIES.length]
    return {
      name: `${uni} Faculty of ${fac} ${Math.floor(i / (UNIVERSITIES.length * FACULTIES.length)) + 1}`.replace(' 1', ''),
      status: i % 15 === 0 ? OrganizationStatus.suspended : OrganizationStatus.active,
      createdAt: randomDate(365),
    }
  })
  await prisma.organization.createMany({ data: orgsData , skipDuplicates : true})
  const createdOrgs = await prisma.organization.findMany({ select: { id: true, name: true } })

  // ── 2. Create 1,000 Users ───────────────────────────────────────────────────
  console.log('👥 Creating 1,000 users...')
  const usersData = Array.from({ length: 1000 }, (_, i) => {
    const fn = FIRST_NAMES[i % FIRST_NAMES.length]
    const ln = LAST_NAMES[(i * 3 + 7) % LAST_NAMES.length]
    const role = i < 20 ? PlatformRole.admin : i < 220 ? PlatformRole.teacher : PlatformRole.student
    const isSuspended = i % 18 === 0
    const hasSeen = i % 10 !== 0

    return {
      email: `user.${i + 1}.${fn.toLowerCase()}.${ln.toLowerCase()}@evalune.test`,
      name: `${fn} ${ln}`,
      role,
      status: isSuspended ? UserStatus.suspended : UserStatus.active,
      suspendedAt: isSuspended ? randomDate(30) : null,
      suspendReason: isSuspended ? 'Policy violation during exam session' : null,
      passwordHash,
      emailVerifiedAt: randomDate(180),
      onboardedAt: randomDate(180),
      lastSeenAt: hasSeen ? randomDate(30) : null, // Realistic active times!
      createdAt: randomDate(365),
    }
  })
  await prisma.user.createMany({ data: usersData , skipDuplicates : true})
  const createdUsers = await prisma.user.findMany({ select: { id: true, name: true, role: true } })

  // ── 3. Create 1,500 Organization Memberships ────────────────────────────────
  console.log('🔗 Creating 1,500 organization memberships...')
  const memberships = []
  for (let i = 0; i < 1500; i++) {
    const user = createdUsers[i % createdUsers.length]
    const org = createdOrgs[(i * 7) % createdOrgs.length]
    memberships.push({
      userId: user.id,
      organizationId: org.id,
      role: i % 10 === 0 ? MembershipRole.owner : MembershipRole.member,
      createdAt: randomDate(180),
    })
  }
  // Filter duplicates on (userId, organizationId)
  const uniqueMemberships = Array.from(
    new Map(memberships.map((m) => [`${m.userId}-${m.organizationId}`, m])).values()
  )
    await prisma.membership.createMany({ data: uniqueMemberships, skipDuplicates: true })
  // ── 4. Create 1,000 Audit Events ────────────────────────────────────────────
  console.log('📜 Creating 1,000 audit events...')
  const auditEvents = Array.from({ length: 1000 }, (_, i) => {
    const template = AUDIT_ACTIONS[i % AUDIT_ACTIONS.length]
    const actor = createdUsers[randomInt(0, createdUsers.length - 1)]
    const targetUser = createdUsers[randomInt(0, createdUsers.length - 1)]
    const targetOrg = createdOrgs[randomInt(0, createdOrgs.length - 1)]

    const targetId = template.targetType === 'user' ? targetUser.id : targetOrg.id
    const targetName = template.targetType === 'user' ? targetUser.name : targetOrg.name

    return {
      actorId: i % 25 === 0 ? null : actor.id, // Occasional System events
      action: template.action,
      targetType: template.targetType,
      targetId,
      organizationId: targetOrg.id,
      details: {
        ...template.details,
        actorName: actor.name,
        targetName,
      },
      ip: `192.168.${randomInt(1, 254)}.${randomInt(1, 254)}`,
      createdAt: randomDate(180),
    }
  })
  await prisma.auditEvent.createMany({ data: auditEvents })

  console.log('🎉 Bulk seeding complete!')
  console.log(`- 100 Organizations`)
  console.log(`- 1,000 Users (password: Password123!)`)
  console.log(`- ${uniqueMemberships.length} Memberships`)
  console.log(`- 1,000 Audit Events`)
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
