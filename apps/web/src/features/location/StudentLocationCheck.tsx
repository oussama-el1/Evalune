import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button, Icon } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import type {
  LocationCheckRequest,
  LocationRuleResponse,
  StudentLocationRuleResponse,
  
} from '@evalune/contracts'
import { getCurrentLocation, getStudentLocationRule, verifyLocationCheck } from './api'
import { attemptApi } from '@/features/live-exam/attempt-api'
import { useOptionalNotifications } from '@/features/notifications/NotificationsProvider'
import { getAuthenticationGeneration } from '@/lib/api'
import { MapRadius, type StudentPosition } from './MapRadius'

export type LocationCheckState =
  | 'ready'
  | 'permission'
  | 'checking'
  | 'passed'
  | 'outside'
  | 'wrong-network'
  | 'denied'
  | 'room-code-required'
  | 'teacher-help'
  | 'verified-failed'

export function StudentLocationCheck()
{

  const { examId, attemptId } = useParams()
  if (!examId || !attemptId)
    {
      return (
        <div className="mx-auto max-w-[720px] px-4 py-8">
          <p className="text-[14px] text-[var(--muted)]">Open the location check from your exam lobby.</p>
        </div>
      )
    }

  return <LocationForm key={JSON.stringify([getAuthenticationGeneration().id, examId, attemptId])} examId={examId} attemptId={attemptId} />
}

function LocationForm({ examId, attemptId }: { examId: string; attemptId: string }) {
  const [rule, setRule] = useState<StudentLocationRuleResponse>()
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const [roomCode, setRoomCode] = useState('')
  const [roomCodeError, setRoomCodeError] = useState('')
  const [verificationError, setVerificationError] = useState('')
  const [locationState, setLocationState] = useState<LocationCheckState>('ready')
  const [distanceM, setDistanceM] = useState<number | null>(null)
  const busy = locationState === 'checking'
  const [admitted, setAdmitted] = useState(false)
  const subscribe = useOptionalNotifications()?.subscribe
  const allPassed = locationState === 'passed'
  const examTitle = rule?.examTitle ?? 'Exam'
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    setLoadError('')

    getStudentLocationRule(examId).then(
      (value) =>
        {
          if (!active) return

          if (!value || (!value.mapEnabled && !value.networkEnabled && !value.roomCodeEnabled))
          {
            navigate(`/student/exams/${examId}/waiting`, { replace: true})
            return
          }
        setRule(value)
        setLocationState(value.mapEnabled ? 'permission' : 'ready')
      },
      (cause) => {
        if (!active) return
        setLoadError(cause instanceof Error ? cause.message : 'Could not load exam rules.')
      },
    )

    return () => {
      active = false
    }
  }, [examId, reload])

  useEffect(() => {
    const auth = getAuthenticationGeneration()
    const controller = new AbortController()
    const current = () => !controller.signal.aborted && auth === getAuthenticationGeneration()
    let reading = false
    let pending = false
    const refresh = async () => {
      if (reading) { pending = true; return }
      if (!current()) return
      reading = true
      try {
        const attempt = await attemptApi.discover(attemptId, controller.signal)
        if (current() && attempt.examId === examId && attempt.admittedAt) setAdmitted(true)
      } catch {
        // Location entry still works via the existing checks.
      } finally {
        reading = false
        if (pending && current()) { pending = false; void refresh() }
      }
    }
    void refresh()
    const unsubscribe = subscribe?.(event => {
      if (event.type === 'reconnected' || (event.type === 'new' && event.item.type === 'exam.teacher-admit')) void refresh()
    })
    return () => { controller.abort(); unsubscribe?.() }
  }, [attemptId, examId, subscribe])

  async function handleAllowAndCheck() {
    if (!rule || busy || allPassed) return

    const body: LocationCheckRequest = {}
    const code = roomCode.trim()
    if (rule.roomCodeEnabled && code.length === 6) body.roomCode = code

    setLocationState('checking')
    setRoomCodeError('')
    setVerificationError('')
    setDistanceM(null)

    if (rule.mapEnabled) {
      try {
        const { coords } = await getCurrentLocation()
        body.lat = coords.latitude
        body.lng = coords.longitude
        body.accuracyM = coords.accuracy
      } catch (cause) {
        if (cause && typeof cause === 'object' && 'code' in cause && cause.code === 1) {
          setLocationState('denied')
        } else {
          setVerificationError('Could not get your location. Try again where your device has a better signal.')
          setLocationState('verified-failed')
        }
        return
      }
    }

    try {
      const result = await verifyLocationCheck(attemptId, body)
      const mapCheck = result.checks.find((check) => check.method === 'map_area')
      const networkCheck = result.checks.find((check) => check.method === 'school_network')
      const roomCheck = result.checks.find((check) => check.method === 'room_code')

      setDistanceM(mapCheck?.distanceM ?? null)

      if (result.passed) {
        setLocationState('passed')
        return
      }

      if (roomCheck && !roomCheck.passed && body.roomCode) {
        setRoomCodeError(roomCheck.failureReason ?? 'Check the code on the projector and try again.')
      }

      if (mapCheck && !mapCheck.passed) {
        if (mapCheck.distanceM != null) {
          setLocationState('outside')
        } else {
          setVerificationError(mapCheck.failureReason ?? 'Could not verify your position. Try again.')
          setLocationState('verified-failed')
        }
      } else if (networkCheck && !networkCheck.passed) {
        setLocationState('wrong-network')
      } else if (roomCheck && !roomCheck.passed) {
        setLocationState('room-code-required')
      } else {
        setVerificationError(result.errorMessage ?? 'We couldn’t complete your location check. Try again.')
        setLocationState('verified-failed')
      }
    } catch (cause) {
      setVerificationError(cause instanceof Error && cause.message
        ? cause.message
        : 'We couldn’t complete your location check. Try again.')
      setLocationState('verified-failed')
    }
  }

  function handleRoomCodeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (roomCode.trim().length === 6)  handleAllowAndCheck()
  }

  function handleAskTeacher() {
    setLocationState('teacher-help')
  }

  const studentPosition: StudentPosition | undefined =
    locationState === 'outside'
      ? { dx: 150, dy: -70, inside: false }
      : (allPassed || locationState === 'room-code-required') && distanceM != null
        ? { dx: 22, dy: 10, inside: true }
        : undefined

  // Subtitle text matching Figma
  const methodsSummary =
    rule?.mapEnabled && rule?.networkEnabled && rule?.roomCodeEnabled
      ? 'Map area, school network, and room code.'
      : [
          rule?.mapEnabled && 'Map area',
          rule?.networkEnabled && 'school network',
          rule?.roomCodeEnabled && 'room code',
        ]
          .filter(Boolean)
          .join(', ') || 'Check your exam location requirements.'

  return (
    <div className="mx-auto max-w-[720px] px-4 py-8 md:px-0 md:py-10">
      {/* ── Page Header & Breadcrumb ─────────────────────────────────────── */}
      <header className="mb-6">
        <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1 text-[13px] leading-[18px] text-[var(--muted)]">
          <Link
            to={`/student/exams/${examId}`}
            className="hover:text-[var(--graphite)] underline-offset-2 hover:underline transition-colors"
          >
            {examTitle}
          </Link>
          <Icon name="chevronR" size={12} className="text-[var(--muted)]" />
          <span className="text-[var(--graphite)] font-medium">Location check</span>
        </nav>

        <h1 className="text-[26px] leading-[34px] md:text-[30px] md:leading-[38px] font-semibold tracking-[-0.015em] text-[var(--graphite)]">
          On-site check
        </h1>
        <p className="mt-1.5 text-[15px] leading-[23px] text-[var(--muted)] max-w-2xl">
          {methodsSummary}
        </p>
      </header>

      {/* ── Error / Loading Fallbacks ────────────────────────────────────── */}
      {admitted ? (
        <div role="status" className="mt-6 space-y-3 rounded-lg border border-line bg-surface p-4">
          <p className="font-medium">Admitted by your teacher</p>
          <p>The Location requirement has been waived. Continue to the waiting room to finish exam entry.</p>
          <LinkButton variant="primary" to={`/student/exams/${examId}/waiting`}>Continue to waiting room</LinkButton>
        </div>
      ) : loadError ? (
        <div role="alert" className="mt-6 space-y-3 rounded-lg border border-[var(--oxide)]/30 bg-[var(--oxide-100)]/60 p-4">
          <p className="text-[14px] text-[var(--oxide)]">{loadError}</p>
          <Button variant="secondary" onClick={() => setReload((n) => n + 1)}>
            Retry
          </Button>
        </div>
      ) : rule === undefined ? (
        <div className="mt-6 flex items-center gap-2 text-[14px] text-[var(--muted)]" role="status">
          <svg className="h-4 w-4 animate-spin text-[var(--muted)]" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
          </svg>
          <span>Loading exam rules…</span>
        </div>
      ) : (
        <>
          {/* ── Top 2-Column Grid: Map Preview & Status Callout ───────────── */}
          <div className={rule.mapEnabled ? 'grid gap-6 md:grid-cols-[1fr_1fr] items-start' : undefined}>
            {/* Map Preview */}
            {rule.mapEnabled && (
              <MapRadius
                student={studentPosition}
              />
            )}

            {/* Status Callout */}
            <div className="space-y-4">
              {/* State: Permission */}
              {locationState === 'permission' && (
                <>
                  <div
                    role="status"
                    className="flex gap-3 rounded-lg border px-4 py-3 border-[#315e72]/30 bg-[#e2ecf1]/60"
                  >
                    <Icon name="info" size={18} className="shrink-0 mt-0.5 text-[#315e72]" />
                    <div className="space-y-1">
                      <p className="text-[14px] font-semibold text-[var(--graphite)]">
                        Allow location access
                      </p>
                      <p className="text-[14px] leading-[20px] text-[#3a4240]">
                        Allow your browser to check your location.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    onClick={handleAllowAndCheck}
                    disabled={busy}
                  >
                    Allow and check
                  </Button>
                </>
              )}

              {/* State: Checking */}
              {locationState === 'checking' && (
                <>
                  <div
                    role="status"
                    className="flex gap-3 rounded-lg border px-4 py-3 border-[#315e72]/30 bg-[#e2ecf1]/60"
                  >
                    <Icon name="info" size={18} className="shrink-0 mt-0.5 text-[#315e72]" />
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--graphite)]">
                        Checking your location
                      </p>
                      <p className="mt-0.5 text-[14px] leading-[20px] text-[#3a4240]">
                        {rule.mapEnabled
                          ? 'This takes a few seconds. Stay near a window if indoor signal is weak.'
                          : 'This takes a few seconds.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[14px] text-[var(--muted)]">
                    <svg className="h-4 w-4 animate-spin text-[var(--muted)]" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                    </svg>
                    <span>Checking…</span>
                  </div>
                </>
              )}

              {allPassed && (
                <div
                  role="status"
                  className="flex gap-3 rounded-lg border px-4 py-3 border-[#2f7258]/30 bg-[#e1f0e9]/60"
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="square"
                    className="shrink-0 mt-0.5 text-[#2f7258]"
                    aria-hidden="true"
                  >
                    <path d="M4.5 10.5l3.5 3.5 7.5-8" />
                  </svg>
                  <div>
                    <p className="text-[14px] font-semibold text-[var(--graphite)]">
                      Location check passed
                    </p>
                    {distanceM != null && (
                      <p className="mt-0.5 text-[14px] leading-[20px] text-[#3a4240]">
                        {distanceM} m from the centre of the exam area.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {locationState === 'room-code-required' && (
                <p role="status" className="rounded-lg border border-line bg-surface px-4 py-3 text-[14px]">
                  Enter the code shown on the projector to finish the location check.
                </p>
              )}

              {/* State: Outside */}
              {locationState === 'outside' && (
                <>
                  <div
                    role="alert"
                    className="flex gap-3 rounded-lg border px-4 py-3 border-[#b54235]/30 bg-[#f7e3e0]/60"
                  >
                    <Icon name="alert" size={18} className="shrink-0 mt-0.5 text-[#b54235]" />
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--graphite)]">
                        You appear to be outside the exam area
                      </p>
                      <p className="mt-0.5 text-[14px] leading-[20px] text-[#3a4240]">
                        Your device reports {distanceM} m from the centre of the exam area. If you are in the room, the signal may be inaccurate.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleAllowAndCheck}
                      disabled={busy}
                    >
                      <Icon name="refresh" size={14} className="mr-1.5" />
                      Try again
                    </Button>
                    <button
                      type="button"
                      onClick={handleAskTeacher}
                      className="rounded-lg px-3 py-2 text-[14px] font-medium text-[var(--evergreen)] hover:bg-[var(--evergreen-50)] transition-colors"
                    >
                      Ask teacher to admit me
                    </button>
                  </div>
                </>
              )}

              {/* State: Wrong Network */}
              {locationState === 'wrong-network' && (
                <>
                  <div
                    role="alert"
                    className="flex gap-3 rounded-lg border px-4 py-3 border-[#b54235]/30 bg-[#f7e3e0]/60"
                  >
                    <Icon name="alert" size={18} className="shrink-0 mt-0.5 text-[#b54235]" />
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--graphite)]">
                        Not on the school network
                      </p>
                      <p className="mt-0.5 text-[14px] leading-[20px] text-[#3a4240]">
                        Connect to the school Wi-Fi network. Mobile hotspots and VPNs are not accepted.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleAllowAndCheck}
                      disabled={busy}
                    >
                      <Icon name="refresh" size={14} className="mr-1.5" />
                      Try again
                    </Button>
                    <button
                      type="button"
                      onClick={handleAskTeacher}
                      className="rounded-lg px-3 py-2 text-[14px] font-medium text-[var(--evergreen)] hover:bg-[var(--evergreen-50)] transition-colors"
                    >
                      Ask teacher to admit me
                    </button>
                  </div>
                </>
              )}

              {/* State: Location Permission Denied */}
              {locationState === 'denied' && (
                <>
                  <div
                    role="alert"
                    className="flex gap-3 rounded-lg border px-4 py-3 border-[#b54235]/30 bg-[#f7e3e0]/60"
                  >
                    <Icon name="alert" size={18} className="shrink-0 mt-0.5 text-[#b54235]" />
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--graphite)]">
                        Location permission denied
                      </p>
                      <p className="mt-0.5 text-[14px] leading-[20px] text-[#3a4240]">
                        Open browser site settings, allow location for evalune.app, then try again. Or ask your teacher to admit you manually.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleAllowAndCheck}
                      disabled={busy}
                    >
                      <Icon name="refresh" size={14} className="mr-1.5" />
                      Try again
                    </Button>
                    <button
                      type="button"
                      onClick={handleAskTeacher}
                      className="rounded-lg px-3 py-2 text-[14px] font-medium text-[var(--evergreen)] hover:bg-[var(--evergreen-50)] transition-colors"
                    >
                      Ask teacher to admit me
                    </button>
                  </div>
                </>
              )}

              {locationState === 'verified-failed' && (
                <>
                  <div
                    role="alert"
                    className="flex gap-3 rounded-lg border px-4 py-3 border-[#b54235]/30 bg-[#f7e3e0]/60"
                  >
                    <Icon name="alert" size={18} className="shrink-0 mt-0.5 text-[#b54235]" />
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--graphite)]">
                        Location verification failed
                      </p>
                      <p className="mt-0.5 text-[14px] leading-[20px] text-[#3a4240]">
                        {verificationError}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={handleAllowAndCheck}
                      disabled={busy}
                    >
                      <Icon name="refresh" size={14} className="mr-1.5" />
                      Try again
                    </Button>
                    <button
                      type="button"
                      onClick={handleAskTeacher}
                      className="rounded-lg px-3 py-2 text-[14px] font-medium text-[var(--evergreen)] hover:bg-[var(--evergreen-50)] transition-colors"
                    >
                      Ask teacher to admit me
                    </button>
                  </div>
                </>
              )}

              {locationState === 'teacher-help' && (
                <div
                  role="status"
                  className="flex gap-3 rounded-lg border px-4 py-3 border-[#f2b705]/50 bg-[#fcf1cc]/70"
                >
                  <Icon name="alert" size={18} className="shrink-0 mt-0.5 text-[#6b5100]" />
                  <div>
                    <p className="text-[14px] font-semibold text-[var(--graphite)]">
                      Ask your teacher for help
                    </p>
                    <p className="mt-0.5 text-[14px] leading-[20px] text-[#3a4240]">
                      Speak to your teacher directly if you need help getting into the exam.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
          {/* ── Room Code Card (US-32 / Figma) ─────────────────────────────── */}
          {rule.roomCodeEnabled && !allPassed && (
            <section className="mt-6 rounded-[10px] border border-line bg-surface overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 min-h-14 py-3">
                <div>
                  <h2 className="text-[17px] leading-[25px] font-semibold text-[var(--graphite)]">
                    Room code
                  </h2>
                  <p className="text-[13px] leading-[18px] text-[var(--muted)]">
                    Shown on the projector. It changes every 60 seconds.
                  </p>
                </div>
              </div>

              <div className="p-5">
                <form onSubmit={handleRoomCodeSubmit} className="flex flex-wrap items-end gap-3">
                  <div className="flex w-48 flex-col gap-1.5">
                    <label htmlFor="rc" className="text-[14px] font-medium text-[var(--graphite)]">
                      6-digit code
                    </label>
                    <input
                      id="rc"
                      inputMode="numeric"
                      placeholder="000 000"
                      required
                      pattern="[0-9]{6}"
                      value={roomCode}
                      disabled={busy}
                      aria-invalid={roomCodeError ? 'true' : undefined}
                      onChange={(e) => {
                        setRoomCodeError('')
                        setRoomCode(e.target.value.replace(/\D/g, '').slice(0, 6)) // replace any non digit char 
                      }}
                      className={`h-10 w-full rounded-lg border bg-surface px-3 text-[18px] text-[var(--graphite)] placeholder:text-[var(--muted)]/80 transition-colors duration-150 focus:outline-none focus:border-[var(--evergreen)] focus:ring-2 focus:ring-[var(--evergreen)]/15 font-mono tracking-[0.2em] ${
                        roomCodeError ? 'border-[var(--oxide)]' : 'border-line-strong'
                      }`}
                    />
                  </div>

                  <Button type="submit" variant="primary" disabled={busy || roomCode.length !== 6}>
                    {busy ? 'Checking…' : 'Check room code'}
                  </Button>

                  {roomCodeError && (
                    <p className="flex items-center gap-1.5 text-[13px] text-[var(--oxide)] w-full mt-1" role="alert">
                      <Icon name="alert" size={14} className="shrink-0 text-[var(--oxide)]" />
                      <span>{roomCodeError}</span>
                    </p>
                  )}
                </form>
              </div>
            </section>
          )}

          {allPassed && (
            <div className="mt-6 flex justify-end">
              <LinkButton variant="primary" to={`/student/exams/${examId}/waiting`}>
                Continue to waiting room
              </LinkButton>
            </div>
          )}

          {!rule.roomCodeEnabled && (locationState === 'ready' || locationState === 'teacher-help') && (
            <div className="mt-6 flex justify-end">
              <Button type="button" variant="primary" onClick={handleAllowAndCheck}>
                Check location
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
