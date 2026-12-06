import { Link } from 'react-router'
import type { LegalSection } from './LegalDocument'
import { legalInfo } from './legalInfo'

/*
 * Terms of Service content (US-43). Rules here must match what the product enforces:
 * docs/features.md, docs/authorization-matrix.md, docs/decisions.md (A7, O1–O4).
 */
const mail = <a href={`mailto:${legalInfo.contactEmail}`}>{legalInfo.contactEmail}</a>

export const termsIntro = (
  <p>
    These terms are the rules for using Evalune. They are short on purpose. How we handle your personal data is
    explained separately in the <Link to="/privacy">Privacy Policy</Link>.
  </p>
)

export const termsSections: readonly LegalSection[] = [
  {
    id: 'accepting',
    title: 'Accepting these terms',
    content: (
      <p>
        By creating an account or taking an exam on Evalune, you agree to these terms. If you use Evalune on behalf of
        a school or another organization, you confirm that you are allowed to act for it.
      </p>
    ),
  },
  {
    id: 'accounts',
    title: 'Your account',
    content: (
      <ul>
        <li>Give your real name and an email address you use; one account is for one person.</li>
        <li>Keep your password private. You are responsible for what is done with your account.</li>
        <li>Tell us at {mail} if you think someone else has used your account.</li>
      </ul>
    ),
  },
  {
    id: 'organizations',
    title: 'Organizations and roles',
    content: (
      <ul>
        <li>
          Each organization has exactly one <strong>owner</strong>, who manages its members and settings, and can
          transfer ownership to another teacher.
        </li>
        <li>
          <strong>Members</strong> are teachers who manage their own exams, and exams that are shared with them.
        </li>
        <li>
          <strong>Students</strong> take the exams they are invited to or join by link, and see their results once the
          teacher publishes them.
        </li>
        <li>
          An organization cannot be deleted, and a teacher cannot be removed from it, while one of their exams is still
          running or being graded.
        </li>
      </ul>
    ),
  },
  {
    id: 'exam-rules',
    title: 'Exam rules',
    content: (
      <>
        <p>When you take an exam, you agree to:</p>
        <ul>
          <li>take it alone, in a single browser window, following the rules shown in the lobby;</li>
          <li>not copy, record or share the questions, during or after the exam;</li>
          <li>not try to get around the exam's security checks.</li>
        </ul>
        <p>
          Integrity alerts (for example leaving fullscreen) are evidence for the teacher to review, not a finding of
          misconduct. The teacher decides whether an attempt stands, and you can ask them to explain their decision.
        </p>
      </>
    ),
  },
  {
    id: 'grading',
    title: 'Grading and results',
    content: (
      <p>
        The teacher is responsible for every grade. Automatic corrections and AI score suggestions help the teacher but
        never replace their decision, and nothing is published before the teacher confirms it. Questions about a grade
        go to the teacher or the organization that ran the exam.
      </p>
    ),
  },
  {
    id: 'content',
    title: 'Your content',
    content: (
      <ul>
        <li>
          Teachers keep ownership of the questions and files they upload. They give Evalune the permission it needs to
          store them and show them to the students they invite.
        </li>
        <li>Only upload content you have the right to use, and never upload someone else's personal data without a reason to.</li>
        <li>Students keep ownership of their answers; the organization that ran the exam can use them to grade it.</li>
      </ul>
    ),
  },
  {
    id: 'acceptable-use',
    title: 'Acceptable use',
    content: (
      <>
        <p>Do not:</p>
        <ul>
          <li>try to access accounts, exams or data that are not yours;</li>
          <li>attack, overload or scan the platform, or collect data from it automatically;</li>
          <li>pretend to be someone else;</li>
          <li>use Evalune for anything illegal.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'suspension',
    title: 'Suspension and deletion',
    content: (
      <p>
        Administrators can suspend an account that breaks these terms; a suspended user is signed out at once. You can
        ask us to delete your account at any time by writing to {mail}. Deleting an account erases your profile, but
        some records still show your name or email address, such as exam invitation lists. The{' '}
        <Link to="/privacy#retention">Privacy Policy</Link> lists them.
      </p>
    ),
  },
  {
    id: 'availability',
    title: 'Availability',
    content: (
      <p>
        We work to keep Evalune available, but we cannot promise it will never be interrupted. Your answers are saved
        on our servers as you go. If an exam is interrupted by a failure on our side, the teacher can give you extra
        time or unlock your attempt.
      </p>
    ),
  },
  {
    id: 'liability',
    title: 'Liability',
    content: (
      <p>
        Evalune is provided as it is. As far as the law allows, we are not responsible for indirect losses caused by
        using it or by not being able to use it. Nothing in these terms limits rights the law gives you and that cannot
        be limited.
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    content: (
      <p>
        When we change these terms, we update the date at the top of this page and tell signed-in users with a
        notification before an important change takes effect. Continuing to use Evalune after that means you accept the
        new terms.
      </p>
    ),
  },
  {
    id: 'law-and-contact',
    title: 'Law and contact',
    content: (
      <p>
        These terms are governed by {legalInfo.governingLaw}. For any question about them, write to {mail}.
      </p>
    ),
  },
]
