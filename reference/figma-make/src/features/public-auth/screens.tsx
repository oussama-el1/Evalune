import { useState, type ReactNode } from 'react'
import { AuthShell, PublicShell } from '../../components/shells'
import { Button, Checkbox, Chip, EmptyState, Field, Input, LinkButton, Notice, Radio, cx, Spinner } from '../../components/ui'
import Icon, { type IconName } from '../../foundations/Icons'
import { EvaluneMark, FortyTwoMark, GoogleMark } from '../../foundations/Logo'
import Link, { navigate, useRoute } from '../../lib/router'
import { signInAs, useStore } from '../../lib/store'

export function PublicWelcome() {
  return (
    <PublicShell>
      <section className="grid gap-12 lg:grid-cols-12 lg:gap-8 pt-4 pb-16 border-b border-line">
        <div className="lg:col-span-7">
          <p className="text-meta font-medium uppercase tracking-[0.1em] text-ever">Online examinations for schools and universities</p>
          <h1 className="mt-4 text-[34px] leading-[40px] sm:text-display font-semibold tracking-[-0.02em] max-w-xl">Set, sit, and review exams with a clear record of what happened.</h1>
          <p className="mt-5 max-w-lg text-body text-ink-2">Evalune imports your existing papers, runs them in a secure fullscreen browser session with a server-held timer, and leaves every grade and integrity decision to the teacher.</p>
          <div className="mt-8 flex flex-wrap gap-3"><LinkButton to="/sign-up" variant="primary" size="lg">Create account</LinkButton><LinkButton to="/sign-in" size="lg">Sign in</LinkButton></div>
          <p className="mt-4 text-meta text-muted">Have an exam link? Open it directly, or <Link to="/exam/K7Q-4MP" className="text-ever underline underline-offset-2">see a sample invitation</Link>.</p>
        </div>
        <div className="lg:col-span-5 lg:pl-8 lg:border-l border-line">
          <ExamPreviewDiagram />
        </div>
      </section>
      <section className="grid gap-px bg-line border border-line rounded-xl overflow-hidden my-14 md:grid-cols-2">
        {[{ h: 'For teachers', items: ['Import DOCX or CSV, then confirm every question before it is saved', 'Remote windows or on-site sessions with map area, school network, and room code', 'Live monitor with lock, message, add time, and manual admission', 'Suggested short-answer scores that you confirm or change'] },
          { h: 'For students', items: ['Join from an invitation or an open link', 'System check before the exam, with plain instructions to fix issues', 'Answers saved to the server as you go; reconnecting never resets the clock', 'Results appear only after your teacher publishes them'] }].map(c => (
          <div key={c.h} className="bg-surface p-8">
            <h2 className="text-section font-semibold">{c.h}</h2>
            <ul className="mt-5 space-y-3">{c.items.map(i => <li key={i} className="flex gap-3 text-[15px] text-ink-2"><Icon name="check" size={18} className="text-ever mt-0.5" />{i}</li>)}</ul>
          </div>))}
      </section>
      <section className="grid gap-8 md:grid-cols-3 pb-8">
        {[['shield', 'No camera or microphone', 'No video, audio, or screen recording, ever. Location checks store only pass/fail and distance.'], ['grading', 'Evidence, not verdicts', 'Integrity alerts are signals for review. The teacher decides whether an attempt stands.'], ['layers', 'Runs on our own servers', 'Question import and answer suggestions are processed on Evalune infrastructure.']].map(([i, h, b]) => (
          <div key={h}><Icon name={i as IconName} size={20} className="text-ever" /><h3 className="mt-3 text-card font-semibold">{h}</h3><p className="mt-1 text-[14px] text-muted">{b}</p></div>))}
      </section>
    </PublicShell>
  )
}
function ExamPreviewDiagram() {
  return (
    <figure aria-label="Exam session preview" className="rounded-xl border border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line px-4 h-11 text-meta"><span className="font-medium">Cell Biology — Midterm</span><span className="font-mono tnum text-ink">00:38:12</span></div>
      <div className="p-5">
        <p className="text-meta text-muted">Question 12 of 32 · 1 point</p>
        <p className="mt-2 text-[15px] font-medium">Which organelle is the primary site of ATP synthesis?</p>
        <div className="mt-4 space-y-2">{['Golgi apparatus', 'Mitochondrion', 'Lysosome'].map((o, i) => <div key={o} className={cx('flex items-center gap-3 rounded-lg border px-3 h-10 text-[14px]', i === 1 ? 'border-ever bg-ever-50' : 'border-line')}><span className={cx('h-4 w-4 rounded-full border flex items-center justify-center', i === 1 ? 'border-ever' : 'border-line-strong')}>{i === 1 && <span className="h-2 w-2 rounded-full bg-ever" />}</span>{o}</div>)}</div>
        <p className="mt-4 flex items-center gap-1.5 text-meta text-leaf"><Icon name="check" size={14} />Saved 09:41:07</p>
      </div>
    </figure>
  )
}

function OAuthButtons({ verb = 'Continue' }: { verb?: string }) {
  return (
    <div className="grid gap-2.5">
      <button onClick={() => navigate('/oauth/google/connecting')} className="flex h-12 items-center justify-center gap-3 rounded-lg border border-line-strong bg-white text-[15px] font-medium text-[#1F1F1F] hover:bg-surface-2 transition-colors"><GoogleMark />{verb} with Google</button>
      <button onClick={() => navigate('/oauth/42/connecting')} className="flex h-12 items-center justify-center gap-3 rounded-lg bg-[#000] text-[15px] font-medium text-white hover:bg-[#222] transition-colors"><FortyTwoMark />{verb} with 42</button>
    </div>
  )
}
function Divider({ children }: { children: ReactNode }) { return <div className="my-6 flex items-center gap-3 text-meta text-muted"><span className="h-px flex-1 bg-line" />{children}<span className="h-px flex-1 bg-line" /></div> }

export function AuthSignIn({ state: initial = 'default' }: { state?: 'default' | 'loading' | 'invalid' | 'locked' | 'network' }) {
  const { setRole } = useStore()
  const [state, setState] = useState(initial)
  const [email, setEmail] = useState('a.okafor@northfield.edu'); const [pw, setPw] = useState(''); const [show, setShow] = useState(false); const [rem, setRem] = useState(true)
  const [err, setErr] = useState<{ email?: string; pw?: string }>({})
  const submit = () => {
    const e: typeof err = {}
    if (!/^\S+@\S+\.\S+$/.test(email)) e.email = 'Enter an email address like name@school.edu.'
    if (!pw) e.pw = 'Enter your password.'
    setErr(e); if (Object.keys(e).length) return
    setState('loading')
    setTimeout(() => {
      if (pw === 'wrong') return setState('invalid')
      if (email.startsWith('h.bauer')) return setState('locked')
      signInAs(email.includes('evalune.com') ? 'admin' : email.includes('student') ? 'student' : 'owner', setRole)
    }, 700)
  }
  return (
    <AuthShell>
      <h1 className="text-[26px] leading-8 font-semibold tracking-[-0.01em]">Sign in to Evalune</h1>
      <p className="mt-1 text-[14px] text-muted">Use the account your school or 42 campus gave you.</p>
      <div className="mt-6"><OAuthButtons /></div>
      <Divider>or with email</Divider>
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); submit() }} noValidate>
        {state === 'invalid' && <Notice tone="error" title="Email or password is incorrect">Check both and try again. After 5 failed attempts, sign-in is paused for 15 minutes.</Notice>}
        {state === 'locked' && <Notice tone="error" title="This account is locked">An administrator suspended this account. Contact support@evalune.com with your account email.</Notice>}
        {state === 'network' && <Notice tone="warning" title="Can't reach Evalune" action={<Button size="sm" onClick={() => setState('default')}>Retry</Button>}>Check your connection. Nothing was submitted.</Notice>}
        <Field label="Email" htmlFor="si-email" error={err.email}><Input id="si-email" type="email" autoComplete="email" value={email} invalid={!!err.email} onChange={e => setEmail(e.target.value)} /></Field>
        <Field label="Password" htmlFor="si-pw" error={err.pw}>
          <div className="relative"><Input id="si-pw" type={show ? 'text' : 'password'} autoComplete="current-password" value={pw} invalid={!!err.pw} onChange={e => setPw(e.target.value)} className="pr-11" />
            <button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(s => !s)} className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center text-muted hover:text-ink"><Icon name={show ? 'eyeOff' : 'eye'} size={18} /></button></div>
        </Field>
        <div className="flex items-center justify-between"><Checkbox checked={rem} onChange={setRem} label="Remember me for 30 days" /><Link to="/forgot-password" className="text-[14px] font-medium text-ever hover:underline">Forgot password?</Link></div>
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={state === 'loading'}>{state === 'loading' ? 'Signing in' : 'Sign in'}</Button>
        <p className="text-meta text-muted">Demo: any password signs you in. Type “wrong” to see the error, or use an @evalune.com / student email to switch roles.</p>
      </form>
      <p className="mt-6 text-[14px] text-ink-2">New to Evalune? <Link to="/sign-up" className="font-medium text-ever hover:underline">Create an account</Link></p>
    </AuthShell>
  )
}

export function AuthSignUp({ state: initial = 'default' }: { state?: 'default' | 'success' }) {
  const { route } = { route: useRoute() }
  const invited = route.path.includes('invite=')
  const [s, setS] = useState(initial)
  const [name, setName] = useState(''); const [email, setEmail] = useState(invited ? 'lea.moreau@student.northfield.edu' : ''); const [pw, setPw] = useState(''); const [terms, setTerms] = useState(false)
  const [tried, setTried] = useState(false)
  const rules = [['At least 12 characters', pw.length >= 12], ['A number', /\d/.test(pw)], ['Upper and lower case', /[a-z]/.test(pw) && /[A-Z]/.test(pw)]] as const
  const strong = rules.every(r => r[1])
  const errs = { name: !name.trim() && 'Enter your full name.', email: !/^\S+@\S+\.\S+$/.test(email) && 'Enter a valid email address.', pw: !strong && 'Password does not meet the requirements below.', terms: !terms && 'Accept the Terms of Service to continue.' }
  if (s === 'success') return (
    <AuthShell><div className="text-center py-6"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-leaf-100 text-leaf"><Icon name="invite" /></span>
      <h1 className="mt-4 text-section font-semibold">Check your inbox</h1><p className="mt-2 text-[14px] text-muted">We sent a verification link to <span className="font-medium text-ink">{email || 'lea.moreau@student.northfield.edu'}</span>. It expires in 24 hours.</p>
      <div className="mt-6 flex flex-col gap-2"><LinkButton to="/verify-email" variant="primary">I've verified my email</LinkButton><Button variant="tertiary">Resend email</Button></div></div></AuthShell>
  )
  return (
    <AuthShell>
      <h1 className="text-[26px] leading-8 font-semibold">Create your account</h1>
      {invited && <div className="mt-3"><Notice tone="info" title="Invitation from Dr. Amara Okafor">Cell Biology — Midterm. Your email was filled in from the invitation.</Notice></div>}
      <div className="mt-6"><OAuthButtons verb="Sign up" /></div>
      <Divider>or with email</Divider>
      <form className="space-y-4" noValidate onSubmit={e => { e.preventDefault(); setTried(true); if (!Object.values(errs).some(Boolean)) setS('success') }}>
        <Field label="Full name" htmlFor="su-n" error={tried ? errs.name || undefined : undefined}><Input id="su-n" autoComplete="name" value={name} onChange={e => setName(e.target.value)} invalid={tried && !!errs.name} /></Field>
        <Field label="Email" htmlFor="su-e" error={tried ? errs.email || undefined : undefined}><Input id="su-e" type="email" value={email} onChange={e => setEmail(e.target.value)} invalid={tried && !!errs.email} readOnly={invited} /></Field>
        <Field label="Password" htmlFor="su-p" error={tried ? errs.pw || undefined : undefined}><Input id="su-p" type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} invalid={tried && !!errs.pw} />
          <ul className="mt-1 grid gap-1">{rules.map(([l, ok]) => <li key={l} className={cx('flex items-center gap-1.5 text-meta', ok ? 'text-leaf' : 'text-muted')}><Icon name={ok ? 'check' : 'x'} size={13} />{l}<span className="sr-only">{ok ? 'met' : 'not met'}</span></li>)}</ul>
        </Field>
        <div><Checkbox checked={terms} onChange={setTerms} label={<span>I accept the <Link to="/terms" className="text-ever underline">Terms of Service</Link> and <Link to="/privacy" className="text-ever underline">Privacy Policy</Link></span>} />
          {tried && errs.terms && <p className="mt-1 text-meta text-oxide flex items-center gap-1"><Icon name="alert" size={13} />{errs.terms}</p>}</div>
        <Button type="submit" variant="primary" size="lg" className="w-full">Create account</Button>
      </form>
      <p className="mt-6 text-[14px] text-ink-2">Already have an account? <Link to="/sign-in" className="font-medium text-ever hover:underline">Sign in</Link></p>
    </AuthShell>
  )
}

type OAuthState = 'connecting' | 'success' | 'denied' | 'error' | 'link' | 'role'
export function AuthOAuthCallback() {
  const { params } = useRoute()
  const { setRole } = useStore()
  const provider = params.provider === '42' ? '42' : 'Google'
  const st = (params.state || 'connecting') as OAuthState
  const [role, setR] = useState<'teacher' | 'student'>('teacher')
  const [name, setName] = useState('Amara Okafor')
  const [orgChoice, setOrg] = useState<'create' | 'join'>('create')
  const mark = provider === '42' ? <span className="text-ink"><FortyTwoMark /></span> : <GoogleMark />
  const body: Record<OAuthState, ReactNode> = {
    connecting: <><div className="flex items-center justify-center gap-4 py-4">{mark}<span className="flex gap-1">{[0, 1, 2].map(i => <span key={i} className="h-1.5 w-1.5 rounded-full bg-ever anim-pulse" style={{ animationDelay: i * 0.2 + 's' }} />)}</span><EvaluneMark /></div>
      <h1 className="text-section font-semibold text-center">Connecting to {provider}</h1><p className="text-center text-[14px] text-muted mt-1">Confirming your identity. This usually takes a few seconds.</p>
      <div className="mt-6 grid grid-cols-2 gap-2 text-meta">{(['success', 'denied', 'error', 'link', 'role'] as OAuthState[]).map(s => <LinkButton key={s} size="sm" to={`/oauth/${params.provider}/${s}`}>Demo: {s}</LinkButton>)}</div></>,
    success: <><Notice tone="success" title={`Signed in with ${provider}`}>Redirecting to your dashboard.</Notice><Button variant="primary" className="w-full mt-5" onClick={() => signInAs('owner', setRole)}>Continue to dashboard</Button></>,
    denied: <><Notice tone="warning" title="Permission was not granted">You cancelled the {provider} consent screen, so nothing was shared with Evalune.</Notice><div className="mt-5 flex gap-2"><LinkButton to={`/oauth/${params.provider}/connecting`} variant="primary">Try again</LinkButton><LinkButton to="/sign-in">Use email instead</LinkButton></div></>,
    error: <><Notice tone="error" title={`${provider} returned an error`}>Code <span className="font-mono">oauth_state_mismatch</span>. Start again from the sign-in page.</Notice><div className="mt-5"><LinkButton to="/sign-in" variant="primary">Back to sign in</LinkButton></div></>,
    link: <><h1 className="text-section font-semibold">Link your {provider} account?</h1><p className="mt-2 text-[14px] text-muted">An Evalune account already uses <span className="font-medium text-ink">a.okafor@northfield.edu</span>. Enter its password once to link {provider} sign-in.</p>
      <div className="mt-4"><Field label="Evalune password" htmlFor="lk"><Input id="lk" type="password" /></Field></div><div className="mt-5 flex gap-2"><Button variant="primary" onClick={() => navigate(`/oauth/${params.provider}/success`)}>Link accounts</Button><LinkButton to="/sign-in">Cancel</LinkButton></div></>,
    role: <><h1 className="text-section font-semibold">Finish your profile</h1><p className="mt-1 text-[14px] text-muted">We need a few details the first time you sign in with {provider}.</p>
      <div className="mt-5 space-y-4"><Field label="Display name" htmlFor="dn"><Input id="dn" value={name} onChange={e => setName(e.target.value)} /></Field>
        <fieldset><legend className="text-[14px] font-medium mb-2">I will use Evalune as</legend><div className="grid grid-cols-2 gap-2">{(['teacher', 'student'] as const).map(r => <button key={r} onClick={() => setR(r)} aria-pressed={role === r} className={cx('rounded-lg border p-3 text-left', role === r ? 'border-ever bg-ever-50' : 'border-line-strong')}><Icon name={r === 'teacher' ? 'exams' : 'user'} className="text-ever" /><p className="mt-2 text-[14px] font-semibold capitalize">{r}</p><p className="text-meta text-muted">{r === 'teacher' ? 'Create and run exams' : 'Take exams I am invited to'}</p></button>)}</div></fieldset>
        {role === 'teacher' && <div className="space-y-2"><Radio name="org" checked={orgChoice === 'create'} onChange={() => setOrg('create')} label="Create an organization" desc="You will be its Owner." /><Radio name="org" checked={orgChoice === 'join'} onChange={() => setOrg('join')} label="Join with an organization invite" desc="Use the link a colleague sent you." /></div>}
        <Button variant="primary" className="w-full" disabled={!name.trim()} onClick={() => role === 'teacher' ? (setRole('owner'), navigate('/teacher/onboarding')) : (setRole('student'), navigate('/exam/K7Q-4MP'))}>Continue</Button></div></>,
  }
  return <AuthShell>{body[st]}</AuthShell>
}

export function AuthForgotPassword() {
  const [sent, setSent] = useState(false); const [email, setEmail] = useState('')
  return <AuthShell>{sent ? <><Notice tone="success" title="Reset link sent">If an account exists for {email}, a link arrives within a few minutes. It expires in 1 hour.</Notice><div className="mt-5"><LinkButton to="/reset-password" variant="primary">Open reset link (demo)</LinkButton></div></> :
    <><h1 className="text-[26px] leading-8 font-semibold">Reset your password</h1><p className="mt-1 text-[14px] text-muted">Accounts created with Google or 42 do not have a password. Sign in with that provider instead.</p>
      <form className="mt-6 space-y-4" onSubmit={e => { e.preventDefault(); if (email.includes('@')) setSent(true) }}><Field label="Email" htmlFor="fp"><Input id="fp" type="email" value={email} onChange={e => setEmail(e.target.value)} /></Field><Button type="submit" variant="primary" className="w-full" disabled={!email.includes('@')}>Send reset link</Button></form>
      <Link to="/sign-in" className="mt-5 inline-block text-[14px] text-ever">Back to sign in</Link></>}</AuthShell>
}
export function AuthResetPassword() {
  const [a, setA] = useState(''); const [b, setB] = useState(''); const [done, setDone] = useState(false)
  const mismatch = b.length > 0 && a !== b
  return <AuthShell>{done ? <><Notice tone="success" title="Password updated">Other sessions were signed out.</Notice><div className="mt-5"><LinkButton to="/sign-in" variant="primary">Sign in</LinkButton></div></> :
    <><h1 className="text-[26px] leading-8 font-semibold">Choose a new password</h1><div className="mt-6 space-y-4"><Field label="New password" hint="At least 12 characters, with a number and mixed case." htmlFor="np"><Input id="np" type="password" value={a} onChange={e => setA(e.target.value)} /></Field>
      <Field label="Confirm password" htmlFor="cp" error={mismatch ? 'Passwords do not match.' : undefined}><Input id="cp" type="password" value={b} invalid={mismatch} onChange={e => setB(e.target.value)} /></Field><Button variant="primary" className="w-full" disabled={a.length < 12 || a !== b} onClick={() => setDone(true)}>Update password</Button></div></>}</AuthShell>
}

function StatusPage({ code, title, body, icon, actions, tone = 'neutral' }: { code?: string; title: string; body: string; icon: IconName; actions: ReactNode; tone?: 'neutral' | 'error' | 'success' }) {
  return (
    <PublicShell narrow>
      <div className="py-10 text-center">
        <span className={cx('mx-auto flex h-12 w-12 items-center justify-center rounded-full', tone === 'error' ? 'bg-oxide-100 text-oxide' : tone === 'success' ? 'bg-leaf-100 text-leaf' : 'bg-ever-100 text-ever')}><Icon name={icon} /></span>
        {code && <p className="mt-5 font-mono text-meta text-muted">{code}</p>}
        <h1 className="mt-2 text-section font-semibold">{title}</h1>
        <p className="mt-2 text-[14px] text-muted">{body}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">{actions}</div>
      </div>
    </PublicShell>
  )
}
export const AuthVerifyEmail = () => <StatusPage tone="success" icon="check" title="Email verified" body="Your account is active. Sign in to see exams you have been invited to." actions={<LinkButton to="/sign-in" variant="primary">Sign in</LinkButton>} />
export const AuthSignedOut = () => <StatusPage icon="logout" title="You are signed out" body="For shared computers, close the browser window as well." actions={<LinkButton to="/sign-in" variant="primary">Sign in again</LinkButton>} />
export const AuthSessionExpired = () => <StatusPage icon="clock" code="SESSION_EXPIRED" title="Your session expired" body="You were inactive for 8 hours. If you were taking an exam, your saved answers are safe on the server." actions={<LinkButton to="/sign-in" variant="primary">Sign in</LinkButton>} />
export const SystemForbidden = () => <StatusPage tone="error" icon="lock" code="403" title="You don't have access to this page" body="This page belongs to a different role or organization. If you think this is a mistake, ask the organization owner." actions={<><LinkButton to="/" variant="primary">Go to my dashboard</LinkButton><LinkButton to="/product-map">Product map</LinkButton></>} />
export const SystemNotFound = () => <StatusPage icon="search" code="404" title="Page not found" body="The link may be mistyped, or the exam was archived." actions={<LinkButton to="/" variant="primary">Go home</LinkButton>} />
export const SystemError = () => <StatusPage tone="error" icon="alert" code="ERR-5021 · ref 9f2c-11ab" title="Something went wrong" body="The request failed on our side. Your work was not lost. Try again in a moment." actions={<><Button variant="primary" onClick={() => location.reload()}>Try again</Button><LinkButton to="/status">System status</LinkButton></>} />
export const SystemMaintenance = () => <StatusPage icon="settings" title="Scheduled maintenance" body="Evalune is unavailable Sunday 4 Oct, 02:00–03:00 UTC. No exams are scheduled during this window." actions={<LinkButton to="/status">System status</LinkButton>} />
export const SystemStatus = () => <PublicShell narrow><h1 className="text-title font-semibold">System status</h1><ul className="mt-6 divide-y divide-line border border-line rounded-xl bg-surface">{['Exam sessions', 'Autosave and timer', 'Import and grading suggestions', 'Sign-in (Google, 42, email)'].map(s => <li key={s} className="flex items-center justify-between px-4 h-12 text-[14px]">{s}<Chip tone="success" icon="check">Operational</Chip></li>)}</ul></PublicShell>

function Legal({ title, updated, sections }: { title: string; updated: string; sections: [string, string[]][] }) {
  return (
    <PublicShell>
      <div className="grid gap-10 lg:grid-cols-[220px_1fr]">
        <nav aria-label="On this page" className="hidden lg:block"><ol className="sticky top-8 space-y-2 text-[14px]">{sections.map(([h], i) => <li key={h}><a href={'#' + location.hash.slice(1).split('#')[0]} onClick={e => { e.preventDefault(); document.getElementById('s' + i)?.scrollIntoView({ behavior: 'smooth' }) }} className="text-muted hover:text-ink"><span className="font-mono text-meta mr-2">{String(i + 1).padStart(2, '0')}</span>{h}</a></li>)}</ol></nav>
        <article className="max-w-[680px]">
          <h1 className="text-title font-semibold">{title}</h1><p className="mt-2 text-meta text-muted">Last updated {updated} · Evalune SAS, 14 rue des Écoles, 75005 Paris</p>
          {sections.map(([h, ps], i) => <section key={h} id={'s' + i} className="mt-10 scroll-mt-8"><h2 className="text-section font-semibold"><span className="font-mono text-muted text-card mr-3">{String(i + 1).padStart(2, '0')}</span>{h}</h2>{ps.map(p => <p key={p.slice(0, 20)} className="mt-3 text-body text-ink-2">{p}</p>)}</section>)}
        </article>
      </div>
    </PublicShell>
  )
}
export const LegalPrivacyPolicy = () => <Legal title="Privacy Policy" updated="14 September 2026" sections={[
  ['Who we are', ['Evalune SAS operates the Evalune examination platform. For exams run by a school, the school is the data controller and Evalune acts as processor under a data processing agreement.']],
  ['What we collect', ['Account data: name, email, avatar, and linked sign-in providers (Google or 42).', 'Exam data: answers, timestamps, autosave records, and integrity events such as FULLSCREEN_EXIT or TAB_HIDDEN, with their time and duration.', 'Location checks: when an on-site exam requires it, your browser shares your position once. We compute the distance to the exam area and store only pass/fail and the rounded distance. Your coordinates are discarded immediately.']],
  ['What we never collect', ['We do not use your camera or microphone, and we do not record your screen. We do not track activity outside the exam tab.']],
  ['Automated assistance', ['Question import and short-answer score suggestions run on servers operated by Evalune. Your answers are not sent to third-party AI providers. A teacher confirms or changes every score; suggestions never become final grades on their own.']],
  ['Retention', ['Attempt records are kept for the period set by your school, 24 months by default. Integrity events are deleted with the attempt.']],
  ['Your rights', ['You can access, correct, export, or delete your data. Requests concerning a school exam are forwarded to that school. Contact privacy@evalune.com.']],
]} />
export const LegalTermsOfService = () => <Legal title="Terms of Service" updated="14 September 2026" sections={[
  ['Accepting these terms', ['By creating an account you agree to these terms. If you use Evalune on behalf of a school, you confirm you are authorised to do so.']],
  ['Accounts', ['Keep your credentials private. You are responsible for activity under your account. Admins may suspend accounts that breach these terms.']],
  ['Organizations', ['Owners manage members and settings. Members manage only their own exams unless an exam is shared with them.']],
  ['Exam conduct', ['Students agree to take exams alone, in a single browser window, according to the rules shown in the lobby. Integrity alerts are evidence for a teacher to review, not a finding of misconduct.']],
  ['Content', ['Teachers keep ownership of the questions they upload. You grant Evalune a limited licence to store and display that content to invited students.']],
  ['Availability and liability', ['We target 99.9% availability and publish maintenance windows in advance. If a session is interrupted by our failure, the teacher can add time or reopen the attempt.']],
]} />

type JoinState = 'valid' | 'expired' | 'revoked' | 'disabled' | 'joined' | 'pending' | 'approved' | 'full'
export function PublicJoinByLink() {
  const { params } = useRoute()
  const st = (params.state || 'valid') as JoinState
  const map: Record<JoinState, [('info' | 'success' | 'warning' | 'error'), string, string] | null> = {
    valid: null, expired: ['warning', 'This link has expired', 'The exam window closed on Thu 1 Oct at 17:00. Ask your teacher for a new invitation.'],
    revoked: ['error', 'Your invitation was revoked', 'Dr. Amara Okafor withdrew this invitation. Contact them if you think this is a mistake.'],
    disabled: ['warning', 'Open link disabled', 'The teacher turned off joining by link. Invited students can still join from their email.'],
    joined: ['success', 'You already joined this exam', 'It is on your dashboard.'], pending: ['info', 'Waiting for teacher approval', 'Your request was sent at 08:41. You will be notified when it is approved.'],
    approved: ['success', 'Request approved', 'You can enter the lobby 15 minutes before the start.'], full: ['error', 'This exam is full', 'All 48 places are taken. The teacher can raise the limit.'],
  }
  const n = map[st]
  return (
    <PublicShell>
      <div className="mx-auto max-w-[720px]">
        <p className="font-mono text-meta text-muted">evalune.app/exam/{params.code || 'K7Q-4MP'}</p>
        <h1 className="mt-2 text-title font-semibold">Cell Biology — Midterm</h1>
        <p className="mt-1 text-body text-muted">Northfield University — Life Sciences · Dr. Amara Okafor</p>
        {n && <div className="mt-6"><Notice tone={n[0]} title={n[1]}>{n[2]}</Notice></div>}
        <dl className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-px bg-line border border-line rounded-xl overflow-hidden">
          {[['Type', 'Remote'], ['Window', 'Thu 1 Oct, 09:00–17:00'], ['Duration', '90 minutes'], ['Approval', 'Required']].map(([k, v]) => <div key={k} className="bg-surface p-4"><dt className="text-meta text-muted">{k}</dt><dd className="mt-1 text-[14px] font-semibold">{v}</dd></div>)}
        </dl>
        <p className="mt-4 text-meta text-muted flex items-center gap-1.5"><Icon name="info" size={14} />This link stops working when the exam window closes. Desktop Chrome is required to take the exam.</p>
        <div className="mt-8 flex flex-wrap gap-2">
          {st === 'valid' && <><LinkButton to="/sign-up?invite=lea.moreau" variant="primary" size="lg">Create account and join</LinkButton><LinkButton to="/sign-in" size="lg">I have an account</LinkButton></>}
          {(st === 'joined' || st === 'approved') && <LinkButton to="/student" variant="primary">Go to dashboard</LinkButton>}
          {st === 'pending' && <LinkButton to="/student">Back to dashboard</LinkButton>}
        </div>
        <div className="mt-10 border-t border-line pt-4"><p className="text-meta text-muted mb-2">Demo states</p><div className="flex flex-wrap gap-1.5">{(Object.keys(map) as JoinState[]).map(s => <LinkButton key={s} size="sm" variant={s === st ? 'primary' : 'secondary'} to={`/exam/${params.code || 'K7Q-4MP'}/${s}`}>{s}</LinkButton>)}</div></div>
      </div>
    </PublicShell>
  )
}
export function SharedHelp() { return <EmptyState title="Help centre" body="Guides for teachers and students, plus contact details for support@evalune.com." action={<LinkButton to="/privacy">Read privacy commitments</LinkButton>} /> }
export { Spinner }
