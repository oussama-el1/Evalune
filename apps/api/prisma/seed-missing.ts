import 'dotenv/config'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { link, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { hashFixturePassword } from './fixture-password'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient, type Prisma } from '../src/generated/prisma/client'

const email = (name: string) => `${name}@fixtures.evalune.test`
const sha256 = (data: string) => createHash('sha256').update(data).digest('hex')
const examCode = () => randomBytes(3).toString('hex').toUpperCase()

// Reserve stable IDs for these fixtures so a second run can keep existing rows.
function fixtureId(name: string): string {
  const hex = sha256(`evalune/seed-missing/${name}`)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

function seedUser(
  db: Prisma.TransactionClient,
  name: string,
  displayName: string,
  role: 'admin' | 'teacher' | 'student',
  passwordHash: string,
  onboardedAt: Date,
) {
  return db.user.upsert({
    where: { email: email(name) },
    create: { email: email(name), name: displayName, role, passwordHash, emailVerifiedAt: onboardedAt, onboardedAt },
    update: {},
  })
}

async function seedOrganization(
  db: Prisma.TransactionClient,
  teacherId: string,
  status: 'active' | 'suspended',
  createdAt: Date,
) {
  const id = fixtureId(`organization-${status}`)
  const organization = await db.organization.upsert({
    where: { id },
    create: {
      id, name: `Seed Organization (${status})`, status,
      ...(status === 'suspended' && { suspendedAt: createdAt, suspendReason: 'Demo account for read-only exam tests' }),
    },
    update: {},
  })
  await db.membership.createMany({
    data: [{ organizationId: organization.id, userId: teacherId, role: 'owner' }],
    skipDuplicates: true,
  })
  return organization
}

export async function seedTeacherOwner(prisma: PrismaClient) {
  const passwordHash = await hashFixturePassword()
  const now = new Date()
  return prisma.$transaction(async (db) => {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(42371023)`
    const teacher = await seedUser(db, 'teacher', 'Seed Teacher', 'teacher', passwordHash, now)
    if (teacher.role !== 'teacher' || teacher.status !== 'active' || teacher.deletedAt) {
      throw new Error(`The fixture account ${teacher.email} already exists and is not an active teacher.`)
    }
    const organization = await seedOrganization(db, teacher.id, 'active', now)
    const membership = await db.membership.findUnique({
      where: { organizationId_userId: { organizationId: organization.id, userId: teacher.id } },
      select: { role: true },
    })
    if (membership?.role !== 'owner' || organization.status !== 'active' || organization.deletedAt) {
      throw new Error('The fixture organization already exists with a different owner or status.')
    }
    return { userId: teacher.id, email: teacher.email, organizationId: organization.id, organization: organization.name }
  })
}

async function seedCsv(
  db: Prisma.TransactionClient,
  uploadsDir: string,
  ownerId: string,
  purpose: 'import_file' | 'export',
  originalName: string,
  content: string,
) {
  const id = fixtureId(purpose)
  const storageKey = `${purpose}/2026/01/${id}.csv`
  const path = resolve(uploadsDir, storageKey)
  const data = Buffer.from(content)
  const temporaryPath = `${path}.${randomUUID()}.tmp`
  await mkdir(dirname(path), { recursive: true })
  try {
    await writeFile(temporaryPath, data, { flag: 'wx', mode: 0o600 })
    await link(temporaryPath, path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    if (!(await readFile(path)).equals(data)) throw new Error(`Seed file already exists with different contents: ${path}`)
  } finally {
    await rm(temporaryPath, { force: true })
  }
  return db.file.upsert({
    where: { storageKey },
    create: {
      id, ownerId, purpose, originalName, storageKey, mimeType: 'text/csv',
      sizeBytes: data.length, checksumSha256: sha256(content),
    },
    update: {},
  })
}

export async function seedMissing(prisma: PrismaClient, uploadsDir: string) {
  const now = Date.now()
  const minutes = (offset: number) => new Date(now + offset * 60_000)
  const passwordHash = await hashFixturePassword()

  return prisma.$transaction(async (db) => {
    // Keep the empty-table checks and inserts together when two developers rerun the seed.
    await db.$executeRaw`SELECT pg_advisory_xact_lock(42371023)`

    const tables: Record<string, { count(args: { take: number }): PromiseLike<number> }> = {
      user: db.user, authToken: db.authToken, oauthIdentity: db.oAuthIdentity, organization: db.organization,
      membership: db.membership, organizationInvitation: db.organizationInvitation, contact: db.contact,
      examJoinLink: db.examJoinLink, examInvitation: db.examInvitation, notification: db.notification, file: db.file,
      question: db.question, exam: db.exam, examQuestion: db.examQuestion, attempt: db.attempt,
      attemptQuestion: db.attemptQuestion, answer: db.answer, importJob: db.importJob, importRow: db.importRow,
      answerGrade: db.answerGrade, attemptResult: db.attemptResult, similarityPair: db.similarityPair, exportJob: db.exportJob,
      integrityPolicy: db.integrityPolicy, integrityEvent: db.integrityEvent, integrityDecision: db.integrityDecision,
      integrityCase: db.integrityCase, systemCheck: db.systemCheck, locationRule: db.locationRule,
      locationCheck: db.locationCheck, auditEvent: db.auditEvent, platformSetting: db.platformSetting,
    }
    const counts = await Promise.all(Object.entries(tables).map(async ([name, table]) => [name, await table.count({ take: 1 })] as const))
    const empty = new Set(counts.filter(([, count]) => count === 0).map(([name]) => name))

    function user(name: string, displayName: string, role: 'admin' | 'teacher' | 'student') {
      return seedUser(db, name, displayName, role, passwordHash, minutes(-60))
    }

    await user('admin', 'Seed Admin', 'admin')
    const teacher = await user('teacher', 'Seed Teacher', 'teacher')
    const lobby = await user('lobby', 'Seed Lobby Student', 'student')
    const live = await user('live', 'Seed Live Student', 'student')
    const denied = await user('denied', 'Seed Denied Student', 'student')
    const revoked = await user('revoked', 'Seed Revoked Student', 'student')
    await user('uninvited', 'Seed Uninvited Student', 'student')

    const activeOrg = await seedOrganization(db, teacher.id, 'active', minutes(-60))
    const suspendedOrg = await seedOrganization(db, teacher.id, 'suspended', minutes(-60))

    async function exam(key: string, data: Omit<Prisma.ExamUncheckedCreateInput, 'id' | 'ownerId'>) {
      const id = fixtureId(key)
      return db.exam.upsert({ where: { id }, create: { id, ownerId: teacher.id, ...data }, update: {} })
    }

    const activeDraft = await exam('active-draft', { organizationId: activeOrg.id, title: 'Seed: Active Draft', type: 'on_site' })
    const suspendedDraft = await exam('suspended-draft', {
      organizationId: suspendedOrg.id, title: 'Seed: Suspended Organization Draft', type: 'on_site',
    })
    const openExam = await exam('on-site', {
      organizationId: activeOrg.id,
      title: 'Seed: On-Site Exam',
      type: 'on_site',
      status: 'open',
      code: examCode(),
      windowStartsAt: minutes(-2),
      windowEndsAt: minutes(28),
      durationMinutes: 60,
      lateJoinMinutes: 30,
      publishedAt: minutes(-60),
      openedAt: minutes(-2),
    })

    for (const row of [activeDraft, suspendedDraft, openExam]) {
      await db.locationRule.upsert({
        where: { examId: row.id },
        create: {
          examId: row.id, mapEnabled: true, centerLat: 33.971588, centerLng: -6.849813, radiusM: 150,
          roomCodeEnabled: true, roomCodeSecret: randomBytes(32).toString('hex'),
        },
        update: {},
      })
      await db.integrityPolicy.upsert({
        where: { examId: row.id },
        create: { examId: row.id, securityLevel: 'strict', violationRule: 'lock_after', violationThreshold: 3 },
        update: {},
      })
    }

    const question = {
      type: 'short' as const,
      text: 'Why does a server validate exam access on each request?',
      options: [],
      correctOptionIds: [],
      partialCredit: false,
      referenceAnswer: 'Permissions may change after sign-in, so the server must check the current permissions.',
      gradingNotes: null,
      points: 2,
    }
    const questionId = fixtureId('question')
    await db.question.upsert({
      where: { id: questionId },
      create: { id: questionId, organizationId: activeOrg.id, ownerId: teacher.id, ...question },
      update: {},
    })
    async function linkQuestion(examId: string, publishedAt: Date | null) {
      return db.examQuestion.upsert({
        where: { examId_questionId: { examId, questionId } },
        create: { examId, questionId, position: 0, frozen: publishedAt ? question : undefined, frozenAt: publishedAt },
        update: {},
      })
    }
    await linkQuestion(activeDraft.id, null)
    const openQuestion = await linkQuestion(openExam.id, openExam.publishedAt)
    await db.examJoinLink.upsert({
      where: { examId: openExam.id },
      create: { examId: openExam.id, requiresApproval: true },
      update: {},
    })

    async function invite(examId: string, student: { id: string; email: string }, status: 'joined' | 'denied' | 'revoked', at = minutes(-2)) {
      await db.examInvitation.upsert({
        where: { examId_email: { examId, email: student.email } },
        create: {
          examId, email: student.email, userId: student.id, source: 'link', status, openedAt: at,
          joinedAt: status === 'joined' ? at : undefined,
          deniedAt: status === 'denied' ? at : undefined,
          revokedAt: status === 'revoked' ? at : undefined,
        },
        update: {},
      })
    }
    await invite(openExam.id, lobby, 'joined')
    await invite(openExam.id, live, 'joined')
    await invite(openExam.id, denied, 'denied')
    await invite(openExam.id, revoked, 'revoked')

    async function attempt(examId: string, studentId: string, data: Omit<Prisma.AttemptUncheckedCreateInput, 'examId' | 'studentId'>) {
      return db.attempt.upsert({
        where: { examId_studentId: { examId, studentId } },
        create: { examId, studentId, ...data },
        update: {},
      })
    }
    const lobbyAttempt = await attempt(openExam.id, lobby.id, { status: 'invited' })
    const liveAttempt = await attempt(openExam.id, live.id, { status: 'in_progress', startedAt: minutes(-1), endsAt: minutes(59) })
    await db.attemptQuestion.createMany({
      data: [{ attemptId: liveAttempt.id, examQuestionId: openQuestion.id, position: 0 }],
      skipDuplicates: true,
    })

    await db.systemCheck.createMany({
      data: [{
        id: fixtureId('system-check'), attemptId: liveAttempt.id, passed: true,
        results: [{ check: 'browser', passed: true }, { check: 'fullscreen', passed: true }],
      }],
      skipDuplicates: true,
    })
    const check = {
      examId: openExam.id, method: 'map_area' as const, accuracyM: 12,
    }
    await db.locationCheck.createMany({
      data: [
        { ...check, id: fixtureId('lobby-failed'), attemptId: lobbyAttempt.id, kind: 'initial', passed: false,
          distanceM: 420, failureReason: 'Reported distance (420m) exceeds the allowed threshold (162m).', checkedAt: minutes(-1) },
        { id: fixtureId('lobby-room-code'), examId: openExam.id, attemptId: lobbyAttempt.id, method: 'room_code',
          kind: 'initial', passed: true, checkedAt: minutes(-1) },
        { ...check, id: fixtureId('live-initial'), attemptId: liveAttempt.id, kind: 'initial', passed: true, distanceM: 25, checkedAt: minutes(-2) },
        { id: fixtureId('live-room-code'), examId: openExam.id, attemptId: liveAttempt.id, method: 'room_code',
          kind: 'initial', passed: true, checkedAt: minutes(-2) },
        { ...check, id: fixtureId('live-recheck'), attemptId: liveAttempt.id, kind: 'recheck', passed: true, distanceM: 32, checkedAt: minutes(-0.5) },
      ],
      skipDuplicates: true,
    })

    if (empty.has('authToken')) {
      await db.authToken.create({
        data: { userId: lobby.id, type: 'password_reset', tokenHash: sha256(randomBytes(32).toString('hex')), expiresAt: minutes(-1) },
      })
    }
    if (empty.has('oauthIdentity')) {
      await db.oAuthIdentity.create({ data: { userId: lobby.id, provider: 'google', providerUserId: 'evalune-seed-google-subject' } })
    }
    if (empty.has('organizationInvitation')) {
      await db.organizationInvitation.create({
        data: {
          organizationId: activeOrg.id, email: email('invited-teacher'), invitedById: teacher.id,
          tokenHash: sha256(randomBytes(32).toString('hex')), expiresAt: minutes(1440),
        },
      })
    }
    if (empty.has('contact')) {
      await db.contact.create({ data: { userId: lobby.id, contactId: live.id, status: 'pending' } })
    }
    if (empty.has('notification')) {
      await db.notification.create({
        data: {
          userId: lobby.id, category: 'invite', type: 'invitation.received', title: 'Seed: On-Site Exam',
          body: 'Your on-site exam is open.', targetUrl: `/exam/${openExam.code}`,
        },
      })
    }
    if (empty.has('file') || empty.has('importJob') || empty.has('importRow')) {
      const file = await seedCsv(
        db, uploadsDir, teacher.id, 'import_file', 'seed-questions.csv',
        `type,text,referenceAnswer,points\nshort,"${question.text}","${question.referenceAnswer}",2\n`,
      )
      const id = fixtureId('import-job')
      await db.importJob.upsert({
        where: { id },
        create: { id, examId: activeDraft.id, fileId: file.id, createdById: teacher.id, format: 'csv', status: 'ready', progress: 100 },
        update: {},
      })
      if (empty.has('importRow')) {
        await db.importRow.create({ data: { importJobId: id, position: 0, status: 'ok', draft: question } })
      }
    }
    // The admin dashboard counts today's received events and groups all events by type.
    const receivedAt = new Date()
    const startOfToday = new Date(receivedAt)
    startOfToday.setUTCHours(0, 0, 0, 0)
    const dashboardAlerts = [
      { type: 'FULLSCREEN_EXIT', severity: 'high', count: 5 },
      { type: 'TAB_HIDDEN', severity: 'medium', count: 4 },
      { type: 'SECOND_SCREEN', severity: 'high', count: 3 },
      { type: 'OUT_OF_AREA', severity: 'high', count: 2 },
    ] as const
    const alertRows = dashboardAlerts.flatMap(({ type, severity, count }) =>
      Array.from({ length: count }, (_, index) => ({
        attemptId: liveAttempt.id,
        examId: openExam.id,
        type,
        severity,
        occurredAt: receivedAt,
        receivedAt,
        clientEventId: `seed-admin-dashboard-${type}-${index + 1}`,
      })),
    )
    await db.integrityEvent.createMany({ data: alertRows, skipDuplicates: true })
    await db.integrityEvent.updateMany({
      where: {
        attemptId: liveAttempt.id,
        clientEventId: { in: alertRows.map((alert) => alert.clientEventId) },
        receivedAt: { lt: startOfToday },
      },
      data: { occurredAt: receivedAt, receivedAt },
    })
    const dashboardCaseId = fixtureId('admin-dashboard-escalation')
    await db.integrityCase.upsert({
      where: { id: dashboardCaseId },
      create: {
        id: dashboardCaseId, attemptId: liveAttempt.id, examId: openExam.id,
        source: 'manual', status: 'open', escalatedToAdminAt: receivedAt,
      },
      update: {},
    })

    if (['answer', 'answerGrade', 'attemptResult', 'similarityPair', 'exportJob', 'integrityDecision'].some((model) => empty.has(model))) {
      const resultsExam = await exam('results', {
        organizationId: activeOrg.id, title: 'Seed: Published Results', status: 'results_published',
        code: examCode(), durationMinutes: 30,
        windowStartsAt: minutes(-1440), windowEndsAt: minutes(-1380), publishedAt: minutes(-1500),
        openedAt: minutes(-1440), closedAt: minutes(-1380), resultsPublishedAt: minutes(-1320),
      })
      const resultsQuestion = await linkQuestion(resultsExam.id, resultsExam.publishedAt)
      const answerIds: string[] = []
      for (const student of [lobby, live]) {
        await invite(resultsExam.id, student, 'joined', minutes(-1445))
        const graded = await attempt(resultsExam.id, student.id, {
          status: 'graded', startedAt: minutes(-1440), endsAt: minutes(-1410),
          submittedAt: minutes(-1415), submitReason: 'student',
        })
        await db.attemptQuestion.createMany({
          data: [{ attemptId: graded.id, examQuestionId: resultsQuestion.id, position: 0 }],
          skipDuplicates: true,
        })
        const answer = await db.answer.upsert({
          where: { attemptId_questionId: { attemptId: graded.id, questionId } },
          create: { attemptId: graded.id, questionId, text: question.referenceAnswer, savedAt: minutes(-1420) },
          update: {},
        })
        answerIds.push(answer.id)
        await db.answerGrade.upsert({
          where: { answerId: answer.id },
          create: {
            answerId: answer.id, attemptId: graded.id, examId: resultsExam.id, questionId, aiStatus: 'ready',
            aiScore: 2, aiReason: 'Identifies why permissions need to be checked again.', aiConfidence: 0.93,
            finalScore: 2, confirmedById: teacher.id, confirmedAt: minutes(-1330),
          },
          update: {},
        })
        await db.attemptResult.upsert({
          where: { attemptId: graded.id },
          create: {
            attemptId: graded.id, examId: resultsExam.id, studentId: student.id,
            totalScore: 2, maxScore: 2, finalScore: 2, publishedAt: minutes(-1320),
          },
          update: {},
        })
        if (empty.has('integrityDecision') && student.id === live.id) {
          await db.integrityDecision.create({
            data: {
              attemptId: graded.id, examId: resultsExam.id, decision: 'accept',
              comment: 'Reviewed the matching answers and accepted the result.', decidedById: teacher.id,
            },
          })
        }
      }
      if (empty.has('similarityPair')) {
        const [answerAId, answerBId] = answerIds.sort()
        await db.similarityPair.create({
          data: { examId: resultsExam.id, questionId, answerAId, answerBId, score: 1, status: 'dismissed', decidedAt: minutes(-1330) },
        })
      }
      if (empty.has('exportJob')) {
        const file = await seedCsv(
          db, uploadsDir, teacher.id, 'export', 'seed-results.csv',
          `student,score,maxScore\n${lobby.email},2,2\n${live.email},2,2\n`,
        )
        await db.exportJob.create({
          data: { examId: resultsExam.id, requestedById: teacher.id, format: 'csv', status: 'ready', fileId: file.id, expiresAt: minutes(10080) },
        })
      }
    }
    if (empty.has('auditEvent')) {
      await db.auditEvent.create({
        data: {
          actorId: teacher.id, action: 'exam.published', targetType: 'exam',
          targetId: openExam.id, organizationId: activeOrg.id, createdAt: minutes(-60),
        },
      })
    }
    if (empty.has('platformSetting')) {
      await db.platformSetting.create({ data: { key: 'seed.example', value: { enabled: true } } })
    }

    return {
      filledTables: [...empty], activeOrgId: activeOrg.id, suspendedOrgId: suspendedOrg.id,
      activeDraftId: activeDraft.id, suspendedDraftId: suspendedDraft.id, openExamId: openExam.id,
      examCode: openExam.code, lobbyAttemptId: lobbyAttempt.id, liveAttemptId: liveAttempt.id,
    }
  }, { timeout: 30_000 })
}

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo fixtures require a development database.')
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error('Set DATABASE_URL in apps/api/.env before running the seed.')
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })

  try {
    if (process.argv.includes('--teacher-owner')) {
      console.table(await seedTeacherOwner(prisma))

      return
    }
    const { filledTables, ...fixtures } = await seedMissing(prisma, process.env.UPLOADS_DIR ?? 'uploads')
    console.log(`Filled previously empty tables: ${filledTables.join(', ') || 'none'}`)
    console.table(fixtures)
    console.log(`Sign in with admin, teacher, lobby, live, denied, revoked, or uninvited at @fixtures.evalune.test.`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
}
