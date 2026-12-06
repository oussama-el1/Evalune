// Owner: Member 3
// Local QA data for the live analytics dashboards (teacher analytics, admin dashboard, /admin/statistics).
// Adds, to a database that may already hold other data: one admin, one teacher with their own school,
// six students, and two closed exams of the same group with graded attempts. Safe to run twice (skips).
// Usage (local only): pnpm --filter @evalune/api exec tsx prisma/seed-analytics-qa.ts
// Every account gets EVALUNE_FIXTURE_PASSWORD from apps/api/.env (git-ignored).
import 'dotenv/config'
import { randomBytes } from 'node:crypto'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client'
import { hashFixturePassword } from './fixture-password'

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })

const DOMAIN = 'analytics-qa.evalune.test'
const now = Date.now()
const days = (n: number) => new Date(now + n * 24 * 60 * 60 * 1000)
const code = () => randomBytes(4).toString('hex').slice(0, 6).toUpperCase()

const QUESTIONS = [
  { type: 'qcm_single' as const, text: 'Which planet is closest to the Sun?', options: [{ id: 'a', text: 'Venus' }, { id: 'b', text: 'Mercury' }, { id: 'c', text: 'Mars' }], correctOptionIds: ['b'], points: 1 },
  { type: 'qcm_multiple' as const, text: 'Select the gas giants.', options: [{ id: 'a', text: 'Jupiter' }, { id: 'b', text: 'Earth' }, { id: 'c', text: 'Saturn' }], correctOptionIds: ['a', 'c'], points: 2 },
  { type: 'short' as const, text: 'Why do planets have seasons?', options: [], correctOptionIds: [], points: 4 },
]

// Per exam: per student [q1 pick, q2 picks, short-answer score out of 4, minutes spent].
const PLANS: [string[], string[], number, number][][] = [
  [[['b'], ['a', 'c'], 3, 25], [['a'], ['a'], 1, 18], [['b'], ['a', 'c'], 4, 30], [['b'], ['c'], 2, 22], [['a'], ['b'], 0, 12], [['b'], ['a', 'c'], 2, 27]],
  [[['b'], ['a', 'c'], 4, 28], [['b'], ['a'], 2, 20], [['b'], ['a', 'c'], 3, 26], [['a'], ['a', 'c'], 3, 24], [['b'], ['b'], 1, 15], [['b'], ['a', 'c'], 4, 29]],
]

async function main() {
  const teacherEmail = `qa-teacher@${DOMAIN}`
  if (await prisma.user.findUnique({ where: { email: teacherEmail } })) {
    console.log('Analytics QA data already exists: nothing to do.')
    return
  }
  const passwordHash = await hashFixturePassword()
  const person = (email: string, name: string, role: 'admin' | 'teacher' | 'student', createdDaysAgo: number) =>
    prisma.user.create({
      data: { email, name, role, passwordHash, status: 'active', emailVerifiedAt: days(-createdDaysAgo), onboardedAt: days(-createdDaysAgo), createdAt: days(-createdDaysAgo) },
    })

  const admin = await person(`qa-admin@${DOMAIN}`, 'QA Admin', 'admin', 40)
  const teacher = await person(teacherEmail, 'QA Teacher', 'teacher', 35)
  // Sign-ups spread over the last month, so the growth charts have a shape.
  const students = []
  for (let index = 0; index < 6; index++) {
    students.push(await person(`qa-student${index + 1}@${DOMAIN}`, `QA Student ${index + 1}`, 'student', 30 - index * 4))
  }
  const organization = await prisma.organization.create({
    data: { name: 'Analytics QA School', createdAt: days(-35), memberships: { create: [{ userId: teacher.id, role: 'owner' }] } },
  })
  const bank = []
  for (const q of QUESTIONS) {
    bank.push(await prisma.question.create({
      data: { organizationId: organization.id, ownerId: teacher.id, type: q.type, text: q.text, options: q.options, correctOptionIds: q.correctOptionIds, points: q.points, tags: ['qa'], difficulty: 'easy', referenceAnswer: q.type === 'short' ? 'The axis is tilted.' : undefined },
    }))
  }

  const examIds: string[] = []
  for (const [examIndex, plan] of PLANS.entries()) {
    const start = days(examIndex === 0 ? -12 : -3)
    const exam = await prisma.exam.create({
      data: {
        organizationId: organization.id, ownerId: teacher.id, title: `QA Astronomy Quiz ${examIndex + 1}`, group: 'QA 101',
        status: 'closed', code: code(), windowStartsAt: start, windowEndsAt: new Date(start.getTime() + 2 * 3600_000),
        durationMinutes: 40, publishedAt: days(examIndex === 0 ? -15 : -6), openedAt: start,
        closedAt: new Date(start.getTime() + 3 * 3600_000), createdAt: days(examIndex === 0 ? -16 : -7),
      },
    })
    examIds.push(exam.id)
    const examQuestions = []
    for (const [position, q] of bank.entries()) {
      const seed = QUESTIONS[position]!
      examQuestions.push(await prisma.examQuestion.create({
        data: {
          examId: exam.id, questionId: q.id, position, frozenAt: exam.publishedAt!,
          frozen: { type: seed.type, text: seed.text, options: seed.options, correctOptionIds: seed.correctOptionIds, partialCredit: false, referenceAnswer: q.referenceAnswer, gradingNotes: null, points: seed.points },
        },
      }))
    }
    for (const [studentIndex, [pick1, pick2, shortScore, minutes]] of plan.entries()) {
      const student = students[studentIndex]!
      const startedAt = new Date(start.getTime() + studentIndex * 60_000)
      await prisma.examInvitation.create({
        data: { examId: exam.id, email: student.email, userId: student.id, source: 'email', status: 'joined', sendCount: 1, joinedAt: startedAt, startedAt },
      })
      const attempt = await prisma.attempt.create({
        data: {
          examId: exam.id, studentId: student.id, status: 'submitted', startedAt,
          endsAt: new Date(startedAt.getTime() + 40 * 60_000), submittedAt: new Date(startedAt.getTime() + minutes * 60_000), submitReason: 'student',
        },
      })
      await prisma.attemptQuestion.createMany({ data: examQuestions.map((eq, position) => ({ attemptId: attempt.id, examQuestionId: eq.id, position })) })
      const scores = [
        pick1[0] === 'b' ? 1 : 0,
        [...pick2].sort().join() === 'a,c' ? 2 : 0,
        shortScore,
      ]
      for (const [q, eq] of examQuestions.entries()) {
        const answer = await prisma.answer.create({
          data: {
            attemptId: attempt.id, questionId: eq.questionId, version: 1, savedAt: startedAt,
            selectedOptionIds: q === 0 ? pick1 : q === 1 ? pick2 : [],
            text: q === 2 ? 'Because the axis of rotation is tilted.' : undefined,
          },
        })
        await prisma.answerGrade.create({
          data: {
            answerId: answer.id, attemptId: attempt.id, examId: exam.id, questionId: eq.questionId,
            autoScore: q < 2 ? scores[q] : undefined, finalScore: scores[q],
            confirmedById: q === 2 ? teacher.id : undefined, confirmedAt: q === 2 ? days(-1) : undefined,
          },
        })
      }
      if (studentIndex === 4) {
        await prisma.integrityEvent.createMany({
          data: ['FULLSCREEN_EXIT', 'TAB_HIDDEN'].map((type, index) => ({
            attemptId: attempt.id, examId: exam.id, type: type as 'FULLSCREEN_EXIT' | 'TAB_HIDDEN', severity: 'medium' as const,
            occurredAt: new Date(startedAt.getTime() + (index + 2) * 60_000), receivedAt: new Date(startedAt.getTime() + (index + 2) * 60_000),
          })),
        })
      }
    }
  }
  console.log(`Created the analytics QA data: admin ${admin.email}, teacher ${teacher.email}, 6 students, exams ${examIds.join(', ')}.`)
  console.log('Password: EVALUNE_FIXTURE_PASSWORD from apps/api/.env.')
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
