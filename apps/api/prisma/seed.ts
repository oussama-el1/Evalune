// Demo data so every member starts from the same database: one organization, two teachers, five
// students, one admin, and an exam in every status with attempts, answers, grades, integrity events
// and notifications. All names and emails are fake (docs/database.md#rules).
//
// Run on an empty database: pnpm --filter @evalune/api prisma:seed
// To start over: pnpm --filter @evalune/api exec prisma migrate reset, then seed again.
// Times are relative to "now", so the open exam is always open when you seed.
//
import 'dotenv/config'
import { createHash, randomBytes } from 'node:crypto'
import { hashFixturePassword } from './fixture-password'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient, type Prisma, type Question } from '../src/generated/prisma/client'

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

const now = Date.now()
const minutes = (n: number) => new Date(now + n * 60_000)
const days = (n: number) => minutes(n * 24 * 60)
const tokenHash = () => createHash('sha256').update(randomBytes(32)).digest('hex')

type QuestionSeed = {
  type: 'qcm_single' | 'qcm_multiple' | 'short'
  text: string
  options?: { id: string; text: string }[]
  correctOptionIds?: string[]
  partialCredit?: boolean
  referenceAnswer?: string
  points: number
  tags: string[]
  difficulty: 'easy' | 'medium' | 'hard'
}

const QUESTIONS: QuestionSeed[] = [
  {
    type: 'qcm_single',
    text: 'Which organelle is the main site of ATP synthesis in eukaryotic cells?',
    options: [
      { id: 'a', text: 'Golgi apparatus' },
      { id: 'b', text: 'Mitochondrion' },
      { id: 'c', text: 'Lysosome' },
      { id: 'd', text: 'Smooth endoplasmic reticulum' },
    ],
    correctOptionIds: ['b'],
    points: 1,
    tags: ['organelles'],
    difficulty: 'easy',
  },
  {
    type: 'qcm_multiple',
    text: 'Select every structure found in plant cells but not in animal cells.',
    options: [
      { id: 'a', text: 'Cell wall' },
      { id: 'b', text: 'Chloroplast' },
      { id: 'c', text: 'Centrioles' },
      { id: 'd', text: 'Large central vacuole' },
    ],
    correctOptionIds: ['a', 'b', 'd'],
    partialCredit: true,
    points: 3,
    tags: ['cell-types'],
    difficulty: 'medium',
  },
  {
    type: 'short',
    text: 'Explain why the fluid mosaic model describes membranes as "fluid".',
    referenceAnswer:
      'Phospholipids and many proteins move sideways within the bilayer, so the membrane behaves like a two-dimensional fluid.',
    points: 4,
    tags: ['membranes'],
    difficulty: 'medium',
  },
  {
    type: 'qcm_single',
    text: 'During which phase of mitosis do sister chromatids separate?',
    options: [
      { id: 'a', text: 'Prophase' },
      { id: 'b', text: 'Metaphase' },
      { id: 'c', text: 'Anaphase' },
      { id: 'd', text: 'Telophase' },
    ],
    correctOptionIds: ['c'],
    points: 1,
    tags: ['cell-division'],
    difficulty: 'easy',
  },
  {
    type: 'qcm_multiple',
    text: 'Which of the following are parts of the cytoskeleton?',
    options: [
      { id: 'a', text: 'Microtubules' },
      { id: 'b', text: 'Intermediate filaments' },
      { id: 'c', text: 'Actin filaments' },
      { id: 'd', text: 'Peroxisomes' },
    ],
    correctOptionIds: ['a', 'b', 'c'],
    points: 2,
    tags: ['cytoskeleton'],
    difficulty: 'medium',
  },
  {
    type: 'short',
    text: 'Describe one difference between active transport and facilitated diffusion.',
    referenceAnswer:
      'Active transport uses energy and can move substances against their gradient; facilitated diffusion is passive and only goes down the gradient.',
    points: 2,
    tags: ['transport'],
    difficulty: 'easy',
  },
]

// The copy stored in ExamQuestion.frozen at publish (decision E1).
function freeze(q: { type: string; text: string; options: Prisma.JsonValue; correctOptionIds: string[]; partialCredit: boolean; referenceAnswer: string | null; gradingNotes: string | null; points: Prisma.Decimal }) {
  return {
    type: q.type,
    text: q.text,
    options: q.options,
    correctOptionIds: q.correctOptionIds,
    partialCredit: q.partialCredit,
    referenceAnswer: q.referenceAnswer,
    gradingNotes: q.gradingNotes,
    points: Number(q.points),
  }
}

// The automatic QCM score: all-or-nothing, or proportional with partial credit (decision E5).
function qcmScore(q: QuestionSeed, selected: string[]): number {
  const correct = new Set(q.correctOptionIds)
  if (q.type === 'qcm_single') return selected.length === 1 && correct.has(selected[0]) ? q.points : 0
  const wrong = selected.filter((id) => !correct.has(id)).length
  const right = selected.filter((id) => correct.has(id)).length
  if (wrong === 0 && right === correct.size) return q.points
  if (!q.partialCredit || wrong > 0) return 0
  return Math.round((q.points * right * 100) / correct.size) / 100
}

async function main() {
  if ((await prisma.user.count()) > 0) {
    throw new Error('The database is not empty. Run `prisma migrate reset` to start from a clean database.')
  }

  // ---- Member 1: people, organization, contacts ----
  const defaultPasswordHash = await hashFixturePassword()

  const person = (email: string, name: string, role: 'admin' | 'teacher' | 'student') =>
    prisma.user.create({
      data: {
        email,
        name,
        role,
        passwordHash: defaultPasswordHash,
        onboardedAt: days(-30),
        emailVerifiedAt: days(-30),
        lastSeenAt: minutes(-5),
      },
    })

  const admin = await person('admin@evalune.test', 'Priya Raman', 'admin')
  const owner = await person('amara.okafor@northfield.test', 'Amara Okafor', 'teacher')
  const member = await person('jonas.lindqvist@northfield.test', 'Jonas Lindqvist', 'teacher')
  const students = [
    await person('lea.moreau@student.northfield.test', 'Léa Moreau', 'student'),
    await person('tomas.rivera@student.northfield.test', 'Tomás Rivera', 'student'),
    await person('hana.sato@student.northfield.test', 'Hana Sato', 'student'),
    await person('kwame.mensah@student.northfield.test', 'Kwame Mensah', 'student'),
    await person('ingrid.halvorsen@student.northfield.test', 'Ingrid Halvorsen', 'student'),
  ]
  // A sign-up that has not verified its email yet.
  await prisma.user.create({ data: { email: 'new.student@student.northfield.test', name: 'Sofia Nowak' } })

  const org = await prisma.organization.create({
    data: {
      name: 'Northfield Demo University',
      memberships: {
        create: [
          { userId: owner.id, role: 'owner' },
          { userId: member.id, role: 'member' },
        ],
      },
      invitations: {
        create: { email: 'marta.ferreira@northfield.test', tokenHash: tokenHash(), invitedById: owner.id, expiresAt: days(5) },
      },
    },
  })

  await prisma.contact.createMany({
    data: [
      // Accepted contact: two rows, one per direction (A27).
      { userId: students[0].id, contactId: students[1].id, status: 'accepted' },
      { userId: students[1].id, contactId: students[0].id, status: 'accepted' },
      // Pending request: the owner asked the member, who sees it under Incoming.
      { userId: owner.id, contactId: member.id, status: 'pending' },
    ],
  })

  // ---- Member 2: question bank ----
  const bank: Question[] = []
  for (const q of QUESTIONS) {
    bank.push(
      await prisma.question.create({
        data: {
          organizationId: org.id,
          ownerId: owner.id,
          type: q.type,
          text: q.text,
          options: q.options ?? [],
          correctOptionIds: q.correctOptionIds ?? [],
          partialCredit: q.partialCredit ?? false,
          referenceAnswer: q.referenceAnswer,
          points: q.points,
          tags: q.tags,
          difficulty: q.difficulty,
        },
      }),
    )
  }
  // Jonas has his own bank: Amara cannot see it (no sharing between teachers).
  const jonasQuestion = await prisma.question.create({
    data: {
      organizationId: org.id,
      ownerId: member.id,
      type: 'qcm_single',
      text: 'Which molecule carries amino acids to the ribosome?',
      options: [
        { id: 'a', text: 'mRNA' },
        { id: 'b', text: 'tRNA' },
        { id: 'c', text: 'rRNA' },
      ],
      correctOptionIds: ['b'],
      tags: ['translation'],
      difficulty: 'easy',
    },
  })

  type ExamInput = Omit<Prisma.ExamUncheckedCreateInput, 'organizationId'>
  // Creates an exam with its questions; frozen copies only once it has been published.
  async function exam(data: ExamInput, questions: typeof bank, published: boolean) {
    const created = await prisma.exam.create({ data: { ...data, organizationId: org.id } })
    for (const [position, q] of questions.entries()) {
      await prisma.examQuestion.create({
        data: {
          examId: created.id,
          questionId: q.id,
          position,
          frozen: published ? freeze(q) : undefined,
          frozenAt: published ? (data.publishedAt as Date) : undefined,
        },
      })
    }
    return created
  }

  type Attempt = { status: Prisma.AttemptCreateInput['status']; picks?: (string[] | string | null)[] }
  // Creates the invitation, the attempt, its question order and its answers. picks[i] is the answer
  // to question i: option ids for QCM, text for short answers, null when unanswered.
  async function attempt(examId: string, studentIndex: number, a: Attempt, startedAt?: Date, durationMin = 60) {
    const student = students[studentIndex]
    const examQuestions = await prisma.examQuestion.findMany({ where: { examId }, orderBy: { position: 'asc' } })
    const started = a.status !== 'invited' && a.status !== 'ready'
    const submitted = ['submitted', 'flagged', 'graded'].includes(a.status as string)

    await prisma.examInvitation.create({
      data: {
        examId,
        email: student.email,
        userId: student.id,
        source: 'email',
        status: 'joined',
        sendCount: 1,
        lastSentAt: days(-3),
        openedAt: days(-2),
        joinedAt: days(-2),
        startedAt: started ? startedAt : undefined,
      },
    })

    const row = await prisma.attempt.create({
      data: {
        examId,
        studentId: student.id,
        status: a.status,
        startedAt: started ? startedAt : undefined,
        endsAt: started && startedAt ? new Date(startedAt.getTime() + durationMin * 60_000) : undefined,
        submittedAt: submitted && startedAt ? new Date(startedAt.getTime() + (durationMin - 10) * 60_000) : undefined,
        submitReason: submitted ? 'student' : undefined,
        lockedAt: a.status === 'locked' ? minutes(-3) : undefined,
        lockReason: a.status === 'locked' ? 'Locked after 3 FULLSCREEN_EXIT events' : undefined,
      },
    })

    if (!started) return { attempt: row, answers: [] }
    // A different order per student: rotate the list by the student's index.
    const order = examQuestions.map((_, i) => examQuestions[(i + studentIndex) % examQuestions.length])
    await prisma.attemptQuestion.createMany({
      data: order.map((eq, position) => ({ attemptId: row.id, examQuestionId: eq.id, position })),
    })

    const answers = []
    for (const [i, eq] of examQuestions.entries()) {
      const pick = a.picks?.[i]
      if (pick === undefined || pick === null) continue
      answers.push({
        examQuestion: eq,
        answer: await prisma.answer.create({
          data: {
            attemptId: row.id,
            questionId: eq.questionId,
            selectedOptionIds: Array.isArray(pick) ? pick : [],
            text: typeof pick === 'string' ? pick : undefined,
            version: 3,
            savedAt: startedAt ? new Date(startedAt.getTime() + (i + 1) * 4 * 60_000) : undefined,
          },
        }),
      })
    }
    return { attempt: row, answers }
  }

  // Grades every answer of an attempt: QCM from the frozen key, short answers with an AI suggestion.
  // confirmed = the teacher accepted every suggestion.
  async function grade(examId: string, attemptId: string, answers: Awaited<ReturnType<typeof attempt>>['answers'], confirmed: boolean, teacherId: string) {
    let total = 0
    for (const { examQuestion, answer } of answers) {
      const q = QUESTIONS.find((s) => s.text === (examQuestion.frozen as { text: string }).text)!
      const isShort = q.type === 'short'
      const score = isShort ? Math.round(q.points * 0.75 * 100) / 100 : qcmScore(q, answer.selectedOptionIds)
      total += score
      await prisma.answerGrade.create({
        data: {
          answerId: answer.id,
          attemptId,
          examId,
          questionId: answer.questionId,
          autoScore: isShort ? undefined : score,
          aiStatus: isShort ? 'ready' : undefined,
          aiScore: isShort ? score : undefined,
          aiReason: isShort ? 'Mentions the main idea of the reference but misses one detail.' : undefined,
          aiConfidence: isShort ? (answer.text && answer.text.length < 40 ? 0.42 : 0.86) : undefined,
          finalScore: confirmed ? score : undefined,
          confirmedById: confirmed ? teacherId : undefined,
          confirmedAt: confirmed ? days(-1) : undefined,
        },
      })
    }
    return total
  }

  const policy = (examId: string, level: 'standard' | 'strict' | 'maximum') =>
    prisma.integrityPolicy.create({
      data: {
        examId,
        securityLevel: level,
        violationRule: level === 'standard' ? 'warn_only' : 'lock_after',
        violationThreshold: level === 'strict' ? 3 : level === 'maximum' ? 1 : undefined,
      },
    })

  // 1. Draft: being prepared, no code, nothing frozen.
  await exam(
    { ownerId: owner.id, title: 'Statistics for Biologists: Quiz 1', group: 'BIO 201', durationMinutes: 40 },
    bank.slice(0, 3),
    false,
  )

  // Draft exam owned by admin
  await exam(
    { ownerId: admin.id, title: 'Admin Assessment: Systems Architecture', group: 'ADM 101', durationMinutes: 60, type: 'on_site' },
    bank.slice(0, 3),
    false,
  )

  // 2. Published, on-site, opens in 5 days: location rule and invitations waiting.
  const labPractical = await exam(
    {
      ownerId: owner.id,
      title: 'Organic Chemistry Lab Practical',
      group: 'CHEM 305',
      type: 'on_site',
      status: 'published',
      code: 'R2H8ZT',
      windowStartsAt: days(5),
      windowEndsAt: new Date(days(5).getTime() + 15 * 60_000),
      lateJoinMinutes: 15,
      durationMinutes: 60,
      publishedAt: days(-1),
    },
    bank.slice(0, 4),
    true,
  )
  await policy(labPractical.id, 'strict')
  await prisma.locationRule.create({
    data: {
      examId: labPractical.id,
      mapEnabled: true,
      centerLat: 33.971588,
      centerLng: -6.849813,
      radiusM: 150,
      roomCodeEnabled: true,
      roomCodeSecret: randomBytes(20).toString('hex'),
    },
  })
  await prisma.examInvitation.createMany({
    data: students.slice(0, 3).map((s, i) => ({
      examId: labPractical.id,
      email: s.email,
      userId: s.id,
      source: 'email' as const,
      status: (['invited', 'opened', 'joined'] as const)[i],
      sendCount: 1,
      lastSentAt: days(-1),
      openedAt: i >= 1 ? minutes(-600) : undefined,
      joinedAt: i === 2 ? minutes(-500) : undefined,
    })),
  })
  await prisma.examInvitation.create({
    data: { examId: labPractical.id, email: 'not.registered@student.northfield.test', source: 'email', status: 'invited', sendCount: 1, lastSentAt: days(-1) },
  })

  // 3. Open, remote, started 30 minutes ago: the live monitor has something to show.
  const midterm = await exam(
    {
      ownerId: owner.id,
      title: 'Cell Biology: Midterm',
      group: 'BIO 214 · Section A',
      status: 'open',
      code: 'K7Q4MP',
      windowStartsAt: minutes(-60),
      windowEndsAt: days(1),
      durationMinutes: 90,
      publishedAt: days(-7),
      openedAt: minutes(-60),
    },
    bank,
    true,
  )
  await policy(midterm.id, 'strict')
  await prisma.examJoinLink.create({ data: { examId: midterm.id, requiresApproval: true, capacity: 50 } })
  await prisma.examInvitation.create({
    data: { examId: midterm.id, email: 'new.student@student.northfield.test', source: 'link', status: 'pending_approval', openedAt: minutes(-20) },
  })
  const live = await attempt(midterm.id, 0, { status: 'in_progress', picks: [['b'], ['a', 'b'], 'Lipids move sideways inside the layer.'] }, minutes(-30), 90)
  const locked = await attempt(midterm.id, 1, { status: 'locked', picks: [['a']] }, minutes(-28), 90)
  await attempt(midterm.id, 2, { status: 'submitted', picks: [['b'], ['a', 'b', 'd'], 'Phospholipids move laterally, so the membrane acts as a fluid.', ['c'], ['a', 'b', 'c'], 'Active transport needs ATP.'] }, minutes(-60), 90)
  await attempt(midterm.id, 3, { status: 'ready' })
  await attempt(midterm.id, 4, { status: 'invited' })
  await prisma.integrityEvent.createMany({
    data: [
      { attemptId: locked.attempt.id, examId: midterm.id, type: 'FULLSCREEN_EXIT', severity: 'high', occurredAt: minutes(-20), durationMs: 11_000, clientEventId: 'ev-1' },
      { attemptId: locked.attempt.id, examId: midterm.id, type: 'FULLSCREEN_EXIT', severity: 'high', occurredAt: minutes(-10), durationMs: 4_000, clientEventId: 'ev-2' },
      { attemptId: locked.attempt.id, examId: midterm.id, type: 'FULLSCREEN_EXIT', severity: 'high', occurredAt: minutes(-3), durationMs: 6_000, clientEventId: 'ev-3' },
      { attemptId: live.attempt.id, examId: midterm.id, type: 'TAB_HIDDEN', severity: 'medium', occurredAt: minutes(-12), durationMs: 6_000, clientEventId: 'ev-1' },
    ],
  })
  await prisma.systemCheck.createMany({
    data: [live, locked].map((a) => ({
      attemptId: a.attempt.id,
      passed: true,
      results: [
        { check: 'browser', passed: true },
        { check: 'fullscreen', passed: true },
        { check: 'single_screen', passed: true },
      ],
      createdAt: minutes(-35),
    })),
  })

  // 4. Closed: everyone submitted yesterday, automatic grading not run yet.
  const microbio = await exam(
    {
      ownerId: owner.id,
      title: 'Microbiology Entry Assessment',
      group: 'BIO 150',
      status: 'closed',
      code: 'H8F2QS',
      windowStartsAt: days(-1),
      windowEndsAt: new Date(days(-1).getTime() + 3 * 60 * 60_000),
      durationMinutes: 45,
      publishedAt: days(-10),
      openedAt: days(-1),
      closedAt: new Date(days(-1).getTime() + 4 * 60 * 60_000),
    },
    bank.slice(0, 2),
    true,
  )
  await policy(microbio.id, 'standard')
  await attempt(microbio.id, 0, { status: 'submitted', picks: [['b'], ['a', 'b', 'd']] }, days(-1), 45)
  await attempt(microbio.id, 1, { status: 'submitted', picks: [['a'], ['a']] }, days(-1), 45)

  // 5. In review: AI suggestions ready, one flagged attempt, one similarity pair to look at.
  const genetics = await exam(
    {
      ownerId: owner.id,
      title: 'Genetics Quiz 3: Linkage',
      group: 'BIO 221',
      status: 'in_review',
      code: 'M4C1WX',
      windowStartsAt: days(-3),
      windowEndsAt: new Date(days(-3).getTime() + 12 * 60 * 60_000),
      durationMinutes: 30,
      resultsVisibility: 'score_and_corrections',
      publishedAt: days(-12),
      openedAt: days(-3),
      closedAt: days(-2),
    },
    [bank[0], bank[2], bank[5]],
    true,
  )
  await policy(genetics.id, 'strict')
  const sharedAnswer = 'Lipids can move around inside the membrane so it is fluid.'
  const g1 = await attempt(genetics.id, 2, { status: 'submitted', picks: [['b'], sharedAnswer, 'Active transport uses ATP, diffusion does not.'] }, days(-3), 30)
  const g2 = await attempt(genetics.id, 3, { status: 'flagged', picks: [['b'], sharedAnswer, 'Uses energy.'] }, days(-3), 30)
  await grade(genetics.id, g1.attempt.id, g1.answers, false, owner.id)
  await grade(genetics.id, g2.attempt.id, g2.answers, false, owner.id)
  const [first, second] = [g1.answers[1].answer.id, g2.answers[1].answer.id].sort()
  const pair = await prisma.similarityPair.create({
    data: { examId: genetics.id, questionId: bank[2].id, answerAId: first, answerBId: second, score: 0.94, status: 'escalated', decidedAt: days(-1) },
  })
  await prisma.integrityCase.create({
    data: { attemptId: g2.attempt.id, examId: genetics.id, source: 'similarity', similarityPairId: pair.id },
  })
  await prisma.integrityEvent.create({
    data: { attemptId: g2.attempt.id, examId: genetics.id, type: 'SIMILAR_ANSWERS', severity: 'medium', occurredAt: days(-2), details: { similarityPairId: pair.id, score: 0.94 } },
  })

  // 6. Results published (Jonas's exam): grades confirmed, one integrity penalty, results frozen.
  const biochem = await exam(
    {
      ownerId: member.id,
      title: 'Biochemistry Unit 2 Test',
      group: 'BIO 240',
      status: 'results_published',
      code: 'P3D7YV',
      windowStartsAt: days(-14),
      windowEndsAt: new Date(days(-14).getTime() + 2 * 60 * 60_000),
      durationMinutes: 75,
      publishedAt: days(-20),
      openedAt: days(-14),
      closedAt: days(-13),
      resultsPublishedAt: days(-10),
    },
    [jonasQuestion],
    true,
  )
  await policy(biochem.id, 'standard')
  const biochemTakers: [studentIndex: number, pick: string, penalty: number][] = [
    [0, 'b', 0],
    [4, 'a', 0],
    [1, 'b', 0.5],
  ]
  for (const [index, pick, penalty] of biochemTakers) {
    const a = await attempt(biochem.id, index, { status: 'graded', picks: [[pick]] }, days(-14), 75)
    const score = Number(a.answers[0].answer.selectedOptionIds[0] === 'b')
    await prisma.answerGrade.create({
      data: { answerId: a.answers[0].answer.id, attemptId: a.attempt.id, examId: biochem.id, questionId: jonasQuestion.id, autoScore: score, finalScore: score, confirmedById: member.id, confirmedAt: days(-11) },
    })
    if (penalty) {
      await prisma.integrityDecision.create({
        data: { attemptId: a.attempt.id, examId: biochem.id, decision: 'penalty', penaltyPoints: penalty, comment: 'Left fullscreen twice for more than 30 seconds.', decidedById: member.id },
      })
    }
    await prisma.attemptResult.create({
      data: { attemptId: a.attempt.id, examId: biochem.id, studentId: students[index].id, totalScore: score, maxScore: 1, penaltyPoints: penalty, finalScore: Math.max(0, score - penalty), publishedAt: days(-10) },
    })
  }

  // 7. Cancelled before it opened.
  const ecology = await exam(
    {
      ownerId: owner.id,
      title: 'Ecology Final Examination',
      group: 'BIO 330',
      type: 'on_site',
      status: 'cancelled',
      code: 'T9B6LN',
      windowStartsAt: days(3),
      windowEndsAt: new Date(days(3).getTime() + 15 * 60_000),
      lateJoinMinutes: 15,
      durationMinutes: 120,
      publishedAt: days(-5),
      cancelledAt: days(-1),
      cancelReason: 'Exam hall unavailable; a new date will be announced.',
    },
    bank.slice(3, 5),
    true,
  )
  await prisma.examInvitation.create({
    data: { examId: ecology.id, email: students[0].email, userId: students[0].id, source: 'email', status: 'invited', sendCount: 1, lastSentAt: days(-5) },
  })

  // ---- Member 1: notifications ----
  await prisma.notification.createMany({
    data: [
      { userId: owner.id, category: 'alert', type: 'integrity.alert', title: 'Integrity alert: Tomás Rivera', body: 'Attempt locked after 3 FULLSCREEN_EXIT events in Cell Biology: Midterm.', targetUrl: `/teacher/exams/${midterm.id}/monitor`, createdAt: minutes(-3) },
      { userId: owner.id, category: 'update', type: 'grading.review_needed', title: '2 answers need review', body: 'Genetics Quiz 3 has low-confidence short answers.', targetUrl: `/teacher/exams/${genetics.id}/grading`, createdAt: days(-1) },
      { userId: member.id, category: 'update', type: 'organization.member_added', title: 'You joined Northfield Demo University', body: 'Member role. Invited by Amara Okafor.', readAt: days(-25), createdAt: days(-30) },
      { userId: students[0].id, category: 'result', type: 'results.published', title: 'Results published: Biochemistry Unit 2 Test', body: 'Your score and corrections are available.', targetUrl: `/student/results/${biochem.id}`, createdAt: days(-10) },
      { userId: students[0].id, category: 'invite', type: 'exam.cancelled', title: 'Exam cancelled: Ecology Final Examination', body: 'Exam hall unavailable; a new date will be announced.', createdAt: days(-1) },
      { userId: students[2].id, category: 'invite', type: 'invitation.received', title: 'New exam: Organic Chemistry Lab Practical', body: 'On-site exam in 5 days. Open the link to join.', targetUrl: '/exam/R2H8ZT', createdAt: days(-1) },
    ],
  })

  // ---- Member 4: audit log ----
  await prisma.auditEvent.createMany({
    data: [
      { actorId: owner.id, action: 'organization.created', targetType: 'organization', targetId: org.id, organizationId: org.id, createdAt: days(-30) },
      { actorId: owner.id, action: 'exam.published', targetType: 'exam', targetId: midterm.id, organizationId: org.id, createdAt: days(-7) },
      { actorId: owner.id, action: 'exam.cancelled', targetType: 'exam', targetId: ecology.id, organizationId: org.id, createdAt: days(-1) },
      { actorId: admin.id, action: 'user.role_changed', targetType: 'user', targetId: member.id, details: { from: 'student', to: 'teacher' }, createdAt: days(-29) },
    ],
  })

  const counts = await Promise.all([prisma.user.count(), prisma.exam.count(), prisma.attempt.count(), prisma.answer.count(), prisma.answerGrade.count()])
  console.log(`Seeded ${counts[0]} users, ${counts[1]} exams, ${counts[2]} attempts, ${counts[3]} answers, ${counts[4]} grades.`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
