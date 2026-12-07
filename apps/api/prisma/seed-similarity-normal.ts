// Owner: Member 4
// Local QA data: a normal closed exam to test the Similar answers check end to end.
// Adds, to a database that may already hold other data: one teacher with their own school and 10 students.
// Safe to run twice (skips).
// Usage (local only): pnpm --filter @evalune/api exec tsx prisma/seed-similarity-normal.ts
// Every account gets EVALUNE_FIXTURE_PASSWORD from apps/api/.env (git-ignored).
//
// "Web Basics Quiz" (closed, owned by sim-teacher): one choice question and two short answers.
// Every student wrote their own answers, except Yassine Amrani and Zineb Fadili, who handed in the same
// text for both short questions. No pair is seeded: run the check from Grading → Similar answers.
// Expected result: exactly 2 pairs (Yassine and Zineb, one per short question).
import 'dotenv/config'
import { randomBytes } from 'node:crypto'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client'
import { hashFixturePassword } from './fixture-password'

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })

const DOMAIN = 'similarity-normal.evalune.test'
const MINUTE = 60_000
const now = Date.now()
const hoursAgo = (n: number) => new Date(now - n * 60 * MINUTE)
const code = () => randomBytes(4).toString('hex').slice(0, 6).toUpperCase()

interface QuestionSpec {
  type: 'qcm_single' | 'short'
  points: number
  text: string
  options: { id: string; text: string }[]
  correctOptionIds: string[]
  reference: string | null
}

const QUESTIONS: QuestionSpec[] = [
  {
    type: 'qcm_single', points: 1, text: 'Which HTTP status code means "Not Found"?',
    options: [{ id: 'a', text: '200' }, { id: 'b', text: '301' }, { id: 'c', text: '404' }, { id: 'd', text: '500' }],
    correctOptionIds: ['c'], reference: null,
  },
  {
    type: 'short', points: 4, text: 'What does HTTPS add to HTTP?', options: [], correctOptionIds: [],
    reference: 'Encryption and server authentication through TLS, so traffic cannot be read or changed in transit.',
  },
  {
    type: 'short', points: 4, text: 'When would you store data in a cookie rather than in localStorage?', options: [], correctOptionIds: [],
    reference: 'When the server must receive it with each request (sessions); localStorage stays in the browser.',
  },
]

const SHARED_HTTPS = 'HTTPS wraps HTTP inside TLS. The certificate proves the site is really who it claims to be, and the session keys encrypt every request so nobody on the network can read or modify it.'
const SHARED_COOKIE = 'Use a cookie when the server needs the value on every request, like a session id, because the browser sends cookies automatically. localStorage never leaves the browser, so it only suits front-end settings.'

// [name, choice, HTTPS answer, cookie answer]. Only Yassine and Zineb share text.
const STUDENTS: [string, string, string, string][] = [
  ['Yassine Amrani', 'c', SHARED_HTTPS, SHARED_COOKIE],
  ['Zineb Fadili', 'c', SHARED_HTTPS, SHARED_COOKIE],
  ['Khadija Mansouri', 'c',
    'A padlock in the address bar. Passwords typed on the page are not sent in clear text anymore.',
    'Cookies can expire on a date I choose, which is handy for a "remember me" checkbox.'],
  ['Anas Belkadi', 'c',
    'It uses port 443 instead of 80 and needs a certificate bought from an authority like Let\'s Encrypt.',
    'If the data has to be marked HttpOnly so JavaScript cannot steal it during an XSS attack.'],
  ['Hiba Saidi', 'd',
    'Security.',
    'Cookies are older, I would just use localStorage for everything nowadays.'],
  ['Reda Ouali', 'c',
    'Before any page is sent, client and server do a handshake to agree on a cipher suite and exchange keys; afterwards the bytes on the wire look random to an observer at the café Wi-Fi.',
    'Small things the backend reads, such as the language preference, because localStorage is limited to the page scripts.'],
  ['Salma Kabbaj', 'c',
    'Integrity: a proxy in the middle cannot inject ads or scripts into the page without the browser noticing.',
    'Never for big data: cookies are capped at about 4 KB and travel in each header, so I keep a shopping cart in localStorage instead.'],
  ['Mehdi Rachidi', 'a',
    'HTTPS is slower because of encryption, but Google ranks secure sites higher.',
    'For tracking users across sites with third-party cookies, which localStorage cannot do.'],
  ['Nada Cherkaoui', 'c',
    'Confidentiality, integrity and authentication. The browser checks the certificate chain up to a trusted root CA before trusting the public key.',
    'For the authentication token, with Secure and SameSite flags, so CSRF and leaks over plain HTTP are limited.'],
  ['Ilyas Bouzid', 'b',
    'I think it makes the website load faster with HTTP/2.',
    'I do not know the difference.'],
]

async function main() {
  const teacherEmail = `sim-teacher@${DOMAIN}`
  if (await prisma.user.findUnique({ where: { email: teacherEmail } })) {
    console.log('Similarity QA data already exists: nothing to do.')
    return
  }
  const passwordHash = await hashFixturePassword()
  const person = (email: string, name: string, role: 'teacher' | 'student') =>
    prisma.user.create({ data: { email, name, role, passwordHash, status: 'active', emailVerifiedAt: hoursAgo(72), onboardedAt: hoursAgo(72) } })

  const teacher = await person(teacherEmail, 'Sim Teacher', 'teacher')
  const organization = await prisma.organization.create({
    data: { name: 'Similarity QA School', memberships: { create: [{ userId: teacher.id, role: 'owner' }] } },
  })
  const start = hoursAgo(4)
  const exam = await prisma.exam.create({
    data: {
      organizationId: organization.id, ownerId: teacher.id, title: 'Web Basics Quiz', group: 'WEB-101', status: 'closed', code: code(),
      windowStartsAt: start, windowEndsAt: hoursAgo(3), durationMinutes: 30, publishedAt: hoursAgo(48), openedAt: start, closedAt: hoursAgo(2),
    },
  })
  const examQuestions = []
  for (const [position, q] of QUESTIONS.entries()) {
    const question = await prisma.question.create({
      data: {
        organizationId: organization.id, ownerId: teacher.id, type: q.type, text: q.text, options: q.options,
        correctOptionIds: q.correctOptionIds, points: q.points, tags: ['web'], difficulty: 'easy', referenceAnswer: q.reference ?? undefined,
      },
    })
    examQuestions.push(await prisma.examQuestion.create({
      data: {
        examId: exam.id, questionId: question.id, position, frozenAt: exam.publishedAt!,
        frozen: {
          type: q.type, text: q.text, options: q.options, correctOptionIds: q.correctOptionIds, partialCredit: false,
          referenceAnswer: q.reference, gradingNotes: null, points: q.points,
        },
      },
    }))
  }

  for (const [index, [name, choice, https, cookie]] of STUDENTS.entries()) {
    const student = await person(`student${index + 1}@${DOMAIN}`, name, 'student')
    const startedAt = new Date(start.getTime() + index * MINUTE)
    const submittedAt = new Date(startedAt.getTime() + (18 + index) * MINUTE)
    await prisma.examInvitation.create({
      data: { examId: exam.id, email: student.email, userId: student.id, source: 'email', status: 'joined', sendCount: 1, joinedAt: startedAt, startedAt },
    })
    const attempt = await prisma.attempt.create({
      data: {
        examId: exam.id, studentId: student.id, status: 'submitted', startedAt, rulesAcceptedAt: startedAt, admittedAt: startedAt,
        endsAt: new Date(startedAt.getTime() + 30 * MINUTE), submittedAt, submitReason: 'student',
      },
    })
    await prisma.attemptQuestion.createMany({
      data: examQuestions.map((examQuestion, position) => ({ attemptId: attempt.id, examQuestionId: examQuestion.id, position })),
    })
    const texts = [null, https, cookie]
    for (const [position, examQuestion] of examQuestions.entries()) {
      const text = texts[position]
      const answer = await prisma.answer.create({
        data: {
          attemptId: attempt.id, questionId: examQuestion.questionId, version: 1, savedAt: submittedAt,
          selectedOptionIds: text === null ? [choice] : [], text: text ?? undefined,
        },
      })
      // The choice question is auto-graded; the short answers wait for the teacher.
      if (text === null) {
        const score = QUESTIONS[0]!.correctOptionIds.includes(choice) ? QUESTIONS[0]!.points : 0
        await prisma.answerGrade.create({
          data: { answerId: answer.id, attemptId: attempt.id, examId: exam.id, questionId: examQuestion.questionId, autoScore: score, finalScore: score },
        })
      }
    }
  }

  console.log('Created the similarity QA data.')
  console.log(`Teacher: ${teacherEmail} (exam "Web Basics Quiz" ${exam.id})`)
  console.log(`Start here: /teacher/exams/${exam.id}/grading/similar (run the check: expect 2 pairs, Yassine Amrani and Zineb Fadili)`)
  console.log('Password: EVALUNE_FIXTURE_PASSWORD from apps/api/.env.')
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
