import type { LegalSection } from './LegalDocument'
import { legalInfo } from './legalInfo'

/*
 * Privacy Policy content (US-43). Every statement must be true of the system as designed:
 * docs/features.md → Privacy, docs/database.md, docs/decisions.md (A7, A9–A11, N2, S7, G6, G7).
 * When the product changes what it stores, update this text in the same pull request.
 */
const mail = <a href={`mailto:${legalInfo.contactEmail}`}>{legalInfo.contactEmail}</a>

export const privacyIntro = (
  <p>
    This page explains what personal data Evalune stores when you use it, why, who can see it, how long we keep it, and
    what you can ask us to do with it. We wrote it to be read, not skimmed past: if something is unclear, write to {mail}.
  </p>
)

export const privacySections: readonly LegalSection[] = [
  {
    id: 'who-we-are',
    title: 'Who we are',
    content: (
      <>
        <p>
          {legalInfo.operator} runs the Evalune online examination platform. You can reach us at {mail}.
        </p>
        <p>
          <strong>Your account:</strong> we decide how your account data is used, so we are its controller.
        </p>
        <p>
          <strong>Your exams:</strong> when a school, university or training centre (an <em>organization</em> on
          Evalune) runs an exam, that organization decides why your exam data is processed and is its controller.
          Evalune processes that data only to run the exam for them. Questions about an exam's results go first to
          the organization that ran it.
        </p>
      </>
    ),
  },
  {
    id: 'what-we-collect',
    title: 'What we collect',
    content: (
      <ul>
        <li>
          <strong>Account:</strong> your name, email address, password (stored only as a one-way hash, never the
          password itself), your avatar (one you upload or, for an account created with Google or 42, the profile
          picture of that account), your role (student or teacher), the Google or 42 account you link, and the last
          time you were online.
        </li>
        <li>
          <strong>Organizations and contacts:</strong> the organizations you belong to and your role in them, the
          invitations you send and receive, and the people you add as contacts.
        </li>
        <li>
          <strong>Exams:</strong> your answers, when each answer was saved, when you started and submitted, your
          scores, and the teacher's comments.
        </li>
        <li>
          <strong>Exam integrity:</strong> events that happen on the exam page only, such as leaving fullscreen or
          switching to another tab, with their time and duration; and the result of the system check before the exam
          (browser, fullscreen support, number of screens).
        </li>
        <li>
          <strong>Location, for on-site exams only:</strong> your browser shares your position when the exam starts
          and every 5 minutes. We compute the distance to the exam room and store only pass or fail, the distance and
          its accuracy. Your coordinates are never stored. We also compare your IP address with the school's network.
        </li>
        <li>
          <strong>Files you upload:</strong> your avatar, question files a teacher imports, and images in questions.
        </li>
        <li>
          <strong>Notifications</strong> we send you, and whether you have read them.
        </li>
        <li>
          <strong>Security records:</strong> a log of important actions (for example a role change or an exam being
          published) with who did it, when, and the IP address used.
        </li>
      </ul>
    ),
  },
  {
    id: 'what-we-never-collect',
    title: 'What we never collect',
    content: (
      <ul>
        <li>We never use your camera or microphone, and we never record your screen.</li>
        <li>We never store your exact position.</li>
        <li>We never track what you do outside the exam tab or outside Evalune.</li>
        <li>We use no advertising, no analytics trackers and no third-party scripts, and we never sell your data.</li>
      </ul>
    ),
  },
  {
    id: 'why-we-use-it',
    title: 'Why we use it, and on what legal basis',
    content: (
      <ul>
        <li>
          <strong>To give you an account and sign you in,</strong> and to send the emails that go with it
          (verification, password reset, invitations): because you asked for the service (performance of a contract).
        </li>
        <li>
          <strong>To run exams, grade them and publish results</strong> on behalf of the organization: on the legal
          basis that organization relies on, usually its educational mission.
        </li>
        <li>
          <strong>To keep exams fair</strong> with integrity events and location checks, only when the teacher turns
          them on for an exam: the organization's legitimate interest in fair exams.
        </li>
        <li>
          <strong>To protect accounts and keep evidence of changes</strong> with the security log: our legitimate
          interest in keeping the platform secure.
        </li>
      </ul>
    ),
  },
  {
    id: 'automated-decisions',
    title: 'Automated assistance and decisions',
    content: (
      <>
        <p>
          Multiple-choice answers are compared automatically with the answer key the teacher confirmed. For short
          answers, an AI model from our AI provider, OpenAI, suggests a score with a short reason.{' '}
          <strong>A teacher confirms or changes every score</strong>, and results appear only when the teacher
          publishes them. The AI receives the text of your answer, never your name or email.
        </p>
        <p>
          Integrity alerts are signals for the teacher, not a finding of cheating. If the teacher chose this rule for
          an exam, too many violations can lock your exam or submit it automatically; the attempt is then flagged, and
          the teacher decides whether it stands.
        </p>
      </>
    ),
  },
  {
    id: 'who-can-see-it',
    title: 'Who can see your data',
    content: (
      <ul>
        <li>
          <strong>The teachers and owners of the organization</strong> that runs your exam see your answers,
          integrity events, location results and scores for that exam.
        </li>
        <li>
          <strong>Other users</strong> can find you by your exact email address or by the first letters of your name.
          Anyone who adds you as a contact sees your name, avatar and whether you are online.
        </li>
        <li>
          <strong>Evalune administrators</strong> can see accounts to give support and to suspend accounts that break
          the Terms of Service.
        </li>
        <li>
          <strong>Google or 42</strong>, only if you choose to sign in with them; their own privacy policies apply to
          that sign-in.
        </li>
        <li>
          <strong>Our email delivery service</strong> receives your email address and the message, only to deliver it.
        </li>
        <li>
          <strong>Our AI provider, OpenAI</strong>, receives the text of your short answers, with the question and the
          teacher's reference answer, only to suggest a score and to find answers that look alike. It never receives
          your name or email, and we ask it not to store what we send.
        </li>
      </ul>
    ),
  },
  {
    id: 'storage-and-security',
    title: 'Where and how we store it',
    content: (
      <>
        <p>
          Your data is stored on servers Evalune operates. To suggest scores, the text of short answers is sent to
          OpenAI, which may process it outside your country. Apart from that, we do not transfer your data to other
          countries ourselves.
        </p>
        <p>
          Connections are encrypted (HTTPS), passwords are stored as one-way hashes, and your session is kept in a
          cookie that page scripts cannot read. Access inside Evalune is limited by role: for example a teacher sees
          only the exams of their own organization.
        </p>
      </>
    ),
  },
  {
    id: 'retention',
    title: 'How long we keep it',
    content: (
      <ul>
        <li>
          <strong>Your account:</strong> until it is deleted. Then your name, email address, password and avatar are
          erased from your account and you are signed out everywhere. Your past exam records stay attached to the
          deleted account, so other students' statistics and the organization's grade history stay correct.
        </li>
        <li>
          <strong>What can still identify you after deletion:</strong>
          <ul>
            <li>
              your email address on exam invitation lists, including exams you joined or asked to join with a link. The
              exam's teacher can see it. We keep it so that deleting an account cannot be used to take an exam twice,
              and because it links your exam records to you, those records are not anonymous;
            </li>
            <li>your email address in the invitations organizations sent you to join them as a teacher;</li>
            <li>your name in notifications already sent to other people, and in emails already delivered;</li>
            <li>your name in the security log, when an administrator changed it.</li>
          </ul>
        </li>
        <li>
          <strong>Exam records:</strong> as long as the organization keeps the exam. Exams are archived, not erased, so
          that grades can be checked later. If an organization is deleted, its teachers lose access, but students keep
          their published results.
        </li>
        <li><strong>Notifications:</strong> read notifications are deleted after 90 days; unread ones are kept.</li>
        <li><strong>Exports</strong> (result sheets and reports): deleted 24 hours after they are created.</li>
        <li><strong>Sessions:</strong> until you sign out or the session expires.</li>
        <li><strong>Location coordinates:</strong> never stored.</li>
        <li>
          <strong>Security log:</strong> kept as a permanent record of who changed what; it is never edited.
        </li>
      </ul>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookies',
    content: (
      <p>
        Evalune uses <strong>one cookie</strong>, which keeps you signed in. It is needed for the service to work, so
        it does not require consent. We set no advertising or analytics cookies, and our fonts and scripts are served
        from our own servers, so opening a page does not contact any other company.
      </p>
    ),
  },
  {
    id: 'your-rights',
    title: 'Your rights',
    content: (
      <>
        <p>You have the right to:</p>
        <ul>
          <li>get a copy of your personal data (access);</li>
          <li>correct data that is wrong or incomplete (rectification);</li>
          <li>have your data deleted (erasure);</li>
          <li>limit how we use your data while a question is being resolved (restriction);</li>
          <li>object to uses based on legitimate interest (objection);</li>
          <li>receive your data in a file you can reuse elsewhere (portability).</li>
        </ul>
        <p>
          You can see and correct your name and avatar yourself on your profile page. Your email address cannot be
          changed, because it proves who you are: to use another one, create a new account. For anything else, write
          to {mail}. We answer within one month, free of charge. Requests about an exam's data are passed
          to the organization that ran it, because it decides about that data.
        </p>
        <p>If you are not satisfied with our answer, you can complain to {legalInfo.authority}.</p>
      </>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    content: (
      <p>
        When we change this policy, we update the date at the top of this page. Before an important change takes
        effect, we tell signed-in users with a notification.
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Contact',
    content: <p>For any question about your data or this policy, write to {mail}.</p>,
  },
]
