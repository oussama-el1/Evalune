// Owner: Member 4
// Local QA data for the teacher integrity review: the Related students panel, the evidence timeline and grading.
// Adds, to a database that may already hold other data: two teachers with their own schools and 16 students.
// Safe to run twice (skips).
// Usage (local only): pnpm --filter @evalune/api exec tsx prisma/seed-integrity-related.ts
// Every account gets EVALUNE_FIXTURE_PASSWORD from apps/api/.env (git-ignored).
//
// "Networks Midterm" (closed, strict policy, auto-submit after 5 violations), owned by rel-teacher.
// A DNS answer written by Lina Haddad circulated in a group chat; the similarity check flagged the copies.
// Lina's report lists 9 related students:
//   - Omar Benali copied both short answers: two escalated pairs, listed once.
//   - Two different students are both named Rania Fassi (ordered by attempt id).
//   - Sara Idrissi (accepted) and Adam Berrada (2-point penalty) already have a decision, so they come last.
//   - Mehdi Lahlou (pair still open) and Salma Ouazzani (pair dismissed: textbook wording) are not listed.
//   - Karim Tazi copied Yasmine Alaoui, not Lina: he is on Yasmine's list only.
// Browser events vary per student: tab switches, copy and paste, a second screen, a second session,
// a long window blur, a disconnection. Hamza Chraibi reached 5 counted violations and was auto-submitted.
// Imane Bennani has violations but no similar answers; Ali Zniber has nothing to review.
// Three short answers still wait for the teacher's review.
// "Networks Quiz" (another teacher and school) pairs Lina with Ines Sefrioui: it must not leak.
import 'dotenv/config'
import { randomBytes } from 'node:crypto'
import { PrismaPg } from '@prisma/adapter-pg'
import type { IntegrityEventInput } from '@evalune/contracts'
import { PrismaClient, type IntegrityEventType, type SubmitReason } from '../src/generated/prisma/client'
import { countsAsViolation, getEventSeverity } from '../src/modules/integrity/utils/integrity-event-rules'
import { hashFixturePassword } from './fixture-password'

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })

const DOMAIN = 'integrity-related.evalune.test'
const MINUTE = 60_000
const now = Date.now()
const hoursAgo = (n: number) => new Date(now - n * 60 * MINUTE)
const code = () => randomBytes(4).toString('hex').slice(0, 6).toUpperCase()

const POLICY = { securityLevel: 'strict', violationRule: 'auto_submit_after', violationThreshold: 5 } as const

interface QuestionSpec {
  type: 'qcm_single' | 'short'
  points: number
  text: string
  options: { id: string; text: string }[]
  correctOptionIds: string[]
  reference: string | null
}

const QCM: QuestionSpec = {
  type: 'qcm_single', points: 1, text: 'Which protocol translates domain names into IP addresses?',
  options: [{ id: 'a', text: 'HTTP' }, { id: 'b', text: 'DNS' }, { id: 'c', text: 'FTP' }, { id: 'd', text: 'SMTP' }],
  correctOptionIds: ['b'], reference: null,
}
const DNS: QuestionSpec = {
  type: 'short', points: 4, text: 'Explain what DNS does when you open a website.', options: [], correctOptionIds: [],
  reference: 'It resolves a domain name to an IP address, querying the root, TLD and authoritative servers.',
}
const TCP: QuestionSpec = {
  type: 'short', points: 4, text: 'Describe the TCP three-way handshake.', options: [], correctOptionIds: [],
  reference: 'SYN, SYN-ACK, ACK: both sides agree on initial sequence numbers before data is sent.',
}

// A short answer: [text, final score]. A null score is still waiting for review, with an AI suggestion when given.
type Short = [string, number | null, { ai: 'ready' | 'pending'; score?: number }?]
// A browser or server event: [type, minutes after the start, blur duration in ms].
type EventSpec = [IntegrityEventType, number, number?]

interface StudentSpec {
  name: string
  pick: string
  dns: Short
  tcp: Short
  events?: EventSpec[]
  submitReason?: SubmitReason
}

const LINA_DNS = 'DNS translates a domain name like example.com into the IP address of the server, so the browser knows where to send the request. The resolver asks the root, then the TLD server, then the authoritative server.'
const YASMINE_DNS = "DNS translates domain names such as example.com into the server's IP address, so the browser knows where to send the request. The resolver asks the root server, then the TLD server, then the authoritative one."

const STUDENTS = {
  lina: {
    name: 'Lina Haddad', pick: 'b',
    dns: [LINA_DNS, 4],
    tcp: ['The client sends SYN, the server replies SYN-ACK and the client answers ACK. After these three steps both sides agree on sequence numbers and data can be sent.', 4],
    events: [['TAB_HIDDEN', 8], ['COPY_ATTEMPT', 9], ['WINDOW_BLUR', 14, 14_000], ['DISCONNECTED', 20], ['RECONNECTED', 21]],
  },
  omar: {
    name: 'Omar Benali', pick: 'b',
    dns: ['DNS translates a domain name like example.com into the IP address of the server so the browser knows where to send its request. The resolver asks the root, then the TLD, then the authoritative server.', 4],
    tcp: ['The client sends SYN, the server replies with SYN-ACK and the client answers ACK. After these three steps both sides agree on the sequence numbers and data can be sent.', 4],
    events: [['PASTE_ATTEMPT', 12], ['PASTE_ATTEMPT', 27], ['SECOND_SCREEN', 3]],
  },
  yasmine: {
    name: 'Yasmine Alaoui', pick: 'b',
    dns: [YASMINE_DNS, 3.5],
    tcp: ['It is a three-way handshake: SYN, SYN/ACK, ACK. It synchronises sequence numbers before any data transfer.', 3],
    events: [['SECOND_SESSION', 16], ['WINDOW_TOO_SMALL', 2]],
  },
  sara: {
    name: 'Sara Idrissi', pick: 'b',
    dns: ['DNS turns a domain name like example.com into the IP address of the server so the browser knows where to send the request; the resolver asks root, TLD, then authoritative servers.', 3.5],
    tcp: ['Three messages open the connection: SYN from the client, SYN-ACK from the server, then ACK. Then the connection is established.', 3],
    events: [['CONTEXT_MENU', 6], ['SELECT_ATTEMPT', 6]],
  },
  adam: {
    name: 'Adam Berrada', pick: 'b',
    dns: ['DNS translates a domain like example.com to the IP address of the server, so that the browser knows where to send the request. The resolver queries the root, then the TLD server and finally the authoritative server.', 3.5],
    tcp: ['The handshake checks that both machines are ready: SYN, then SYN ACK, then ACK.', 2],
    events: [['PRINT_ATTEMPT', 22], ['SHORTCUT_BLOCKED', 22]],
  },
  nour: {
    name: 'Nour El Amrani', pick: 'b',
    dns: ['DNS translate a domain name (example.com) into the IP adress of the server so the browser know where to send the request. Resolver asks root then TLD then authoritative server.', 3],
    tcp: ['Client and server exchange SYN and ACK packets three times to open the connection.', 2],
  },
  hamza: {
    name: 'Hamza Chraibi', pick: 'a',
    dns: ['DNS translates a domain name like example.com into the server IP address so the browser knows where to send the request. It asks the root, then the TLD server, then the authoritative server.', 3],
    tcp: ['SYN, ACK, FIN.', 1],
    events: [['TAB_HIDDEN', 5], ['FULLSCREEN_EXIT', 7], ['TAB_HIDDEN', 11], ['FULLSCREEN_EXIT', 15], ['TAB_HIDDEN', 18]],
    submitReason: 'violation_rule',
  },
  rania1: {
    name: 'Rania Fassi', pick: 'b',
    dns: ['DNS translates a name like example.com into the IP address of the server, so the browser knows where the request goes. The resolver asks the root, the TLD server, then the authoritative server.', 3.5],
    tcp: ['A handshake with SYN, SYN-ACK and ACK so both sides know the initial sequence numbers.', 3],
    events: [['WINDOW_BLUR', 19, 6_000]],
  },
  rania2: {
    name: 'Rania Fassi', pick: 'b',
    dns: ['DNS converts a domain name like example.com into the IP address of the server so the browser knows where to send the request. First the root, then the TLD, then the authoritative server answer.', 3],
    tcp: ['Client sends SYN, server SYN-ACK, client ACK. It makes TCP reliable from the start.', 3],
    events: [['FULLSCREEN_EXIT', 31]],
  },
  youssef: {
    name: 'Youssef Kettani', pick: 'b',
    dns: ['DNS translates a domain name like example.com into an IP address of the server, so the browser knows where to send its request. The resolver asks the root, then TLD, then authoritative server.', 4],
    tcp: ['The TCP handshake opens the connection in three steps (SYN, SYN-ACK, ACK) and agrees on window size and sequence numbers.', 4],
    events: [['CUT_ATTEMPT', 10]],
  },
  mehdi: {
    name: 'Mehdi Lahlou', pick: 'b',
    dns: ['DNS is like a phone book: it translates a domain name like example.com into the IP address of the server. The resolver asks the root, the TLD and then the authoritative server.', 4],
    tcp: ['SYN, then SYN-ACK, then ACK; afterwards the connection is ESTABLISHED on both sides.', 3.5],
    events: [['SECOND_SESSION', 4]],
  },
  salma: {
    name: 'Salma Ouazzani', pick: 'b',
    dns: ['The DNS translates domain names into IP addresses. A resolver asks the root server, then the TLD server, then the authoritative name server.', 3],
    tcp: ['TCP uses a three-way handshake (SYN, SYN-ACK, ACK) to set up a reliable connection.', 3.5],
  },
  karim: {
    name: 'Karim Tazi', pick: 'b',
    dns: ["DNS translates domain names such as example.com into the server's IP address so that the browser knows where to send the request. The resolver asks the root server, then the TLD server, then the authoritative one.", 3.5],
    tcp: ['Three packets: SYN, SYN-ACK, ACK. It makes sure the server is listening before sending data.', 2.5],
    events: [['SECOND_SCREEN', 2], ['TAB_HIDDEN', 24]],
  },
  imane: {
    name: 'Imane Bennani', pick: 'c',
    dns: ['It resolves names to IP addresses using a hierarchy of servers and caches the result for the TTL.', 2],
    tcp: ["It's when the client and the server say hello before talking.", null, { ai: 'ready', score: 1 }],
    events: [['TAB_HIDDEN', 13], ['CONTEXT_MENU', 25]],
  },
  ali: {
    name: 'Ali Zniber', pick: 'b',
    dns: ['When I type a URL, my computer asks a DNS resolver for the IP. If it is not cached, the resolver walks the hierarchy from the root servers down to the authoritative server for the domain.', null, { ai: 'ready', score: 4 }],
    tcp: ['The client picks an initial sequence number and sends SYN; the server acknowledges it and sends its own (SYN-ACK); the client acknowledges with ACK.', null, { ai: 'pending' }],
  },
} satisfies Record<string, StudentSpec>
type StudentKey = keyof typeof STUDENTS

// [student A, student B, question, similarity score, pair status]
const PAIRS: [StudentKey, StudentKey, 'dns' | 'tcp', number, 'open' | 'dismissed' | 'escalated'][] = [
  ['lina', 'omar', 'dns', 0.97, 'escalated'], ['lina', 'omar', 'tcp', 0.95, 'escalated'],
  ['lina', 'yasmine', 'dns', 0.91, 'escalated'], ['lina', 'sara', 'dns', 0.89, 'escalated'],
  ['lina', 'adam', 'dns', 0.92, 'escalated'], ['lina', 'nour', 'dns', 0.86, 'escalated'],
  ['lina', 'hamza', 'dns', 0.96, 'escalated'], ['lina', 'rania1', 'dns', 0.93, 'escalated'],
  ['lina', 'rania2', 'dns', 0.88, 'escalated'], ['lina', 'youssef', 'dns', 0.98, 'escalated'],
  ['yasmine', 'karim', 'dns', 0.97, 'escalated'],
  ['lina', 'mehdi', 'dns', 0.84, 'open'], ['lina', 'salma', 'dns', 0.81, 'dismissed'],
]

type Exam = Awaited<ReturnType<typeof createExam>>
type Seeded = { attemptId: string; answers: Record<string, string> }

async function main() {
  const teacherEmail = `rel-teacher@${DOMAIN}`
  if (await prisma.user.findUnique({ where: { email: teacherEmail } })) {
    console.log('Related students QA data already exists: nothing to do.')
    return
  }
  const passwordHash = await hashFixturePassword()
  const person = (email: string, name: string, role: 'teacher' | 'student') =>
    prisma.user.create({ data: { email, name, role, passwordHash, status: 'active', emailVerifiedAt: hoursAgo(72), onboardedAt: hoursAgo(72) } })

  const teacher = await person(teacherEmail, 'Rel Teacher', 'teacher')
  const otherTeacher = await person(`rel-other-teacher@${DOMAIN}`, 'Rel Other Teacher', 'teacher')
  const accounts = {} as Record<StudentKey | 'ines', { id: string; email: string }>
  for (const [key, spec] of Object.entries(STUDENTS) as [StudentKey, StudentSpec][]) {
    accounts[key] = await person(`${key}@${DOMAIN}`, spec.name, 'student')
  }
  accounts.ines = await person(`ines@${DOMAIN}`, 'Ines Sefrioui', 'student')

  const midterm = await createExam(teacher.id, 'Related Students QA School', 'Networks Midterm', { qcm: QCM, dns: DNS, tcp: TCP })
  const attempts = {} as Record<StudentKey, Seeded>
  for (const [key, spec] of Object.entries(STUDENTS) as [StudentKey, StudentSpec][]) {
    attempts[key] = await createAttempt(midterm, accounts[key], spec)
  }
  for (const [a, b, question, score, status] of PAIRS) {
    await createPair(midterm, question, attempts[a], attempts[b], score, status)
  }
  await recordDecision(midterm.examId, attempts.sara.attemptId, teacher.id, 'accept', null,
    'Same wording as the course slides; the rest of the exam is her own work.')
  await recordDecision(midterm.examId, attempts.adam.attemptId, teacher.id, 'penalty', 2,
    'The DNS answer was copied from a classmate.')

  const quiz = await createExam(otherTeacher.id, 'Related Students Other School', 'Networks Quiz', { dns: DNS })
  const linaElsewhere = await createAttempt(quiz, accounts.lina, { ...STUDENTS.lina, events: [] })
  const ines = await createAttempt(quiz, accounts.ines, { name: 'Ines Sefrioui', pick: 'b', dns: [LINA_DNS, 4], tcp: ['', null] })
  await createPair(quiz, 'dns', linaElsewhere, ines, 0.99, 'escalated')

  console.log('Created the related students QA data.')
  console.log(`Teacher: ${teacherEmail} (exam "Networks Midterm" ${midterm.examId})`)
  console.log(`Other school teacher: rel-other-teacher@${DOMAIN} (exam "Networks Quiz" ${quiz.examId})`)
  console.log(`Start here: /teacher/exams/${midterm.examId}/integrity/${attempts.lina.attemptId} (Lina Haddad)`)
  console.log('Password: EVALUNE_FIXTURE_PASSWORD from apps/api/.env.')
}

/** A closed exam in a new school owned by the teacher, with its policy and frozen questions. */
async function createExam(ownerId: string, school: string, title: string, questions: Record<string, QuestionSpec>) {
  const organization = await prisma.organization.create({
    data: { name: school, memberships: { create: [{ userId: ownerId, role: 'owner' }] } },
  })
  const start = hoursAgo(5)
  const exam = await prisma.exam.create({
    data: {
      organizationId: organization.id, ownerId, title, group: 'NET-201', status: 'closed', code: code(),
      windowStartsAt: start, windowEndsAt: hoursAgo(3), durationMinutes: 45,
      publishedAt: hoursAgo(48), openedAt: start, closedAt: hoursAgo(2),
      integrityPolicy: { create: POLICY },
    },
  })
  const ids: Record<string, { questionId: string; examQuestionId: string; spec: QuestionSpec }> = {}
  for (const [position, [key, q]] of Object.entries(questions).entries()) {
    const question = await prisma.question.create({
      data: {
        organizationId: organization.id, ownerId, type: q.type, text: q.text, options: q.options, correctOptionIds: q.correctOptionIds,
        points: q.points, tags: ['networks'], difficulty: 'medium', referenceAnswer: q.reference ?? undefined,
      },
    })
    const examQuestion = await prisma.examQuestion.create({
      data: {
        examId: exam.id, questionId: question.id, position, frozenAt: exam.publishedAt!,
        frozen: {
          type: q.type, text: q.text, options: q.options, correctOptionIds: q.correctOptionIds, partialCredit: false,
          referenceAnswer: q.reference, gradingNotes: null, points: q.points,
        },
      },
    })
    ids[key] = { questionId: question.id, examQuestionId: examQuestion.id, spec: q }
  }
  return { examId: exam.id, ownerId, start, questions: ids }
}

/** A submitted attempt with the student's own answers, grades and browser events. */
async function createAttempt(exam: Exam, student: { id: string; email: string }, spec: StudentSpec): Promise<Seeded> {
  const startedAt = new Date(exam.start.getTime() + Math.floor(Math.random() * 4) * MINUTE)
  const events = spec.events ?? []
  const lastEvent = Math.max(0, ...events.map(([, minute]) => minute))
  const submittedAt = spec.submitReason === 'violation_rule'
    ? new Date(startedAt.getTime() + lastEvent * MINUTE)
    : new Date(startedAt.getTime() + (34 + Math.floor(Math.random() * 10)) * MINUTE)

  await prisma.examInvitation.create({
    data: { examId: exam.examId, email: student.email, userId: student.id, source: 'email', status: 'joined', sendCount: 1, joinedAt: startedAt, startedAt },
  })
  const attempt = await prisma.attempt.create({
    data: {
      examId: exam.examId, studentId: student.id, status: 'submitted', startedAt, rulesAcceptedAt: startedAt, admittedAt: startedAt,
      endsAt: new Date(startedAt.getTime() + 45 * MINUTE), submittedAt, submitReason: spec.submitReason ?? 'student',
    },
  })
  await prisma.attemptQuestion.createMany({
    data: Object.values(exam.questions).map(({ examQuestionId }, position) => ({ attemptId: attempt.id, examQuestionId, position })),
  })

  const answers: Record<string, string> = {}
  for (const [key, { questionId, spec: question }] of Object.entries(exam.questions)) {
    const short = key === 'dns' ? spec.dns : key === 'tcp' ? spec.tcp : null
    const answer = await prisma.answer.create({
      data: {
        attemptId: attempt.id, questionId, version: 1, savedAt: submittedAt,
        selectedOptionIds: short ? [] : [spec.pick], text: short ? short[0] : undefined,
      },
    })
    answers[key] = answer.id
    await prisma.answerGrade.create({ data: { answerId: answer.id, attemptId: attempt.id, examId: exam.examId, questionId, ...grade(exam.ownerId, question, spec.pick, short) } })
  }

  if (events.length > 0) {
    await prisma.integrityEvent.createMany({ data: events.map((event) => eventRow(exam.examId, attempt.id, startedAt, event)) })
  }
  return { attemptId: attempt.id, answers }
}

/** Choice questions are auto-graded; short answers carry the teacher's score or a waiting AI suggestion. */
function grade(teacherId: string, question: QuestionSpec, pick: string, short: Short | null) {
  if (!short) {
    const score = question.correctOptionIds.includes(pick) ? question.points : 0
    return { autoScore: score, finalScore: score }
  }
  const [, score, ai] = short
  if (score !== null) return { finalScore: score, confirmedById: teacherId, confirmedAt: hoursAgo(1) }
  if (ai?.ai === 'ready') {
    return { aiStatus: 'ready' as const, aiScore: ai.score, aiConfidence: 0.72, aiReason: 'Partly matches the reference answer.' }
  }
  return { aiStatus: 'pending' as const }
}

/** Same severity and violation flag the integrity service computes for the exam's policy. */
function eventRow(examId: string, attemptId: string, startedAt: Date, [type, minute, durationMs]: EventSpec) {
  const occurredAt = new Date(startedAt.getTime() + minute * MINUTE)
  const details = type === 'WINDOW_BLUR' ? { tabStayedVisible: true } : undefined
  const input = { clientEventId: '', type, occurredAt: occurredAt.toISOString(), durationMs, details } as IntegrityEventInput
  const serverEvent = type === 'SECOND_SESSION' || type === 'DISCONNECTED' || type === 'RECONNECTED'
  const counted = !serverEvent && countsAsViolation(input, POLICY.securityLevel)
  return {
    examId, attemptId, type, severity: getEventSeverity(type, counted), occurredAt,
    receivedAt: new Date(occurredAt.getTime() + 800), durationMs, details, countsAsViolation: counted,
  }
}

/** Same rows as the grading escalate action: the pair, then one open case for each attempt. */
async function createPair(exam: Exam, question: 'dns' | 'tcp', a: Seeded, b: Seeded, score: number, status: 'open' | 'dismissed' | 'escalated') {
  const [answerAId, answerBId] = [a.answers[question]!, b.answers[question]!].sort()
  const pair = await prisma.similarityPair.create({
    data: {
      examId: exam.examId, questionId: exam.questions[question]!.questionId, answerAId, answerBId, score, status,
      decidedAt: status === 'open' ? null : hoursAgo(1),
    },
  })
  if (status !== 'escalated') return
  for (const attemptId of [a.attemptId, b.attemptId].sort()) {
    await prisma.integrityCase.create({ data: { attemptId, examId: exam.examId, source: 'similarity', similarityPairId: pair.id } })
  }
}

/** Same rows as the record decision action: the decision, then only this attempt's cases resolved. */
async function recordDecision(
  examId: string, attemptId: string, decidedById: string, decision: 'accept' | 'penalty', penaltyPoints: number | null, comment: string,
) {
  await prisma.integrityDecision.create({ data: { examId, attemptId, decision, penaltyPoints, comment, decidedById } })
  await prisma.integrityCase.updateMany({
    where: { examId, attemptId, status: 'open' },
    data: { status: 'resolved', resolvedAt: new Date() },
  })
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
