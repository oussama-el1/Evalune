import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'
import type { SystemCheckLobbyResponse, SystemCheckResponse, SystemCheckType } from '@evalune/contracts'
import { Button, Icon, Notice, PageHeader, Panel, Spinner } from '@evalune/ui'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import { LinkButton } from '@/components/LinkButton'
import { attemptApi } from '../live-exam/attempt-api'
import { attemptEntry } from '../live-exam/student-exam-view'
import { getSystemCheckLobby, submitSystemCheck } from './api'
import { getStudentLocationRule } from '../location/api'

function readSetup()
{

  const browser = navigator as Navigator &
  {
    userAgentData?: { mobile: boolean; brands: { brand: string; version: string }[] }
  }

  const chrome = browser.userAgentData?.brands.find(({ brand }) => brand === 'Google Chrome')

  const version = chrome?.version ?? browser.userAgent.match(/Chrome\/(\d+)/)?.[1]

  const desktopChrome = browser.userAgentData ? !browser.userAgentData.mobile && Boolean(chrome)
    : Boolean(version) && !/Mobile|Android|Edg\/|OPR\/|SamsungBrowser\/|YaBrowser\//.test(browser.userAgent)

  //indicates whether the display environment is extended across multiple screens
  const extended = (window.screen as Screen & { isExtended?: boolean }).isExtended 

  return {
    desktopChrome,
    browserLabel: desktopChrome ? `Browser: Chrome ${version ?? ''} on desktop` : 'Desktop Google Chrome not detected',
    largeScreen: window.screen.width >= 1280 && window.screen.height >= 720,
    singleDisplay: typeof extended === 'boolean' ? !extended : undefined,
    fullscreen: Boolean(document.fullscreenElement),
  }
}

async function enterFullscreen()
{
  if (document.fullscreenElement || !document.fullscreenEnabled) // Check if the document is already in fullscreen mode or if fullscreen is not enabled
      return
  try {
    await document.documentElement.requestFullscreen()
  } catch {
    // Submit the observed fullscreen state even when the browser declines the request.
  }
}

export function StudentLobby()
{
  const { examId } = useParams()
  const { state } = useSession()
  const auth = getAuthenticationGeneration()
  if (!examId || state.status !== 'signed-in' || auth.ended) return null
  return <Lobby key={JSON.stringify([examId, state.session.user.id, auth.id])} examId={examId} />
}

function Lobby({ examId }: { examId: string }) // get system check policy and display the lobby
{
  const [policy, setPolicy] = useState<SystemCheckLobbyResponse>()
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const auth = getAuthenticationGeneration()
    const current = () => !controller.signal.aborted && !auth.ended && auth === getAuthenticationGeneration()
    setLoadError('')
    setPolicy(undefined)

    queueMicrotask(async () => {
      if (!current()) return
      try {
        const data = await getSystemCheckLobby(examId, controller.signal)
        if (!current()) return
        if (data.examId !== examId) throw new Error('The lobby did not match this exam.')
        if (attemptEntry(examId, data.attempt)) {
          setPolicy(data)
          return
        }
        const prepared = await attemptApi.prepare(examId, controller.signal)
        if (!current()) return
        if (prepared.examId !== examId) throw new Error('The attempt did not match this exam.')
        setPolicy({ ...data, attempt: { id: prepared.attemptId, status: prepared.status } })
      } catch (error) {
        if (current()) setLoadError(error instanceof Error ? error.message : 'Could not open the lobby.')
      }
    })
    return () => controller.abort()
  }, [examId, reload])

  const recovery = policy && attemptEntry(examId, policy.attempt)
  if (policy && recovery) return (
    <div className="mx-auto max-w-[720px]">
      <PageHeader title={policy.examTitle} description={recovery.statusLabel} />
      <LinkButton variant="primary" to={recovery.to} state={{ examTitle: policy.examTitle }}>
        {recovery.label}
      </LinkButton>
    </div>
  )

  return (
    <div className="mx-auto max-w-[720px]">
      <PageHeader
        breadcrumb={policy && (
          <nav aria-label="Breadcrumb"className="mb-3 flex items-center gap-1.5 text-[13px] text-[var(--muted)]">
            {/* Plain text until the exam page /student/exams/:examId exists (US-21). */}
            <span>{policy.examTitle}</span>
            <Icon name="chevronR" size={12} />
            <span aria-current="page" className="text-ink-2">Lobby</span>
          </nav>
        )}
        title="System check"
        description="We check your setup before the timer starts."
      />
      {loadError ? (
        <Notice tone="error" title="Could not open the lobby" action={<Button onClick={() => setReload((count) => count + 1)}>Retry</Button>}>
          {loadError}
        </Notice>
      ) : policy ? (
        <LobbyChecks policy={policy} />
      ) : (
        <div className="flex items-center gap-2 text-meta text-muted" role="status"><Spinner /> Loading exam requirements…</div>
      )}
    </div>
  )
}

function LobbyChecks({ policy }: { policy: SystemCheckLobbyResponse })
{
  const [rulesAccepted, setRulesAccepted] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<SystemCheckResponse>()
  const [device, setDevice] = useState(readSetup)
  const [connected, setConnected] = useState(navigator.onLine)
  const [routing, setRouting] = useState(false)
  const [routingError, setRoutingError] = useState('')
  const started = useRef(false)
  const submitting = useRef(false)
  const navigate = useNavigate()


  const { attempt, examId, examType } = policy
  const ready = attempt?.status === 'ready'
 

  function continueLabel(): string {
    if (routing) return 'Loading...'
    if (examType === 'on_site' && !ready) return 'Continue to location check'
    return 'Continue'
  }

  async function handleContinue()
  {
    if (!attempt || !canContinue || routing) return

    try
      {
        setRouting(true)
        setRoutingError('')
        if (examType === 'on_site' && !ready)
        {
          const location_rule = await getStudentLocationRule(examId)
          const needsLocation = Boolean(location_rule?.mapEnabled || location_rule?.roomCodeEnabled || location_rule?.networkEnabled)
          if (needsLocation)
           {
              navigate(`/student/exams/${examId}/location/${attempt.id}`)
              return
           }
        }
        navigate(`/student/exams/${examId}/waiting`)
      }
      catch (error)
      {
        setRoutingError('Could not continue to the waiting room.')
      }
      finally
      {
        setRouting(false)
      }
  }


  // Run the system checks and submit the results to the server
  const runChecks = useCallback(async (requestFullscreen: boolean) =>
    {
      if (submitting.current || attempt?.status !== 'invited')
          return

      started.current = true
      submitting.current = true
      setRunning(true)
      setError('')
      setResult(undefined)
      try {

        if (requestFullscreen && policy.requireFullscreen)
            await enterFullscreen()

        const setup = readSetup()

        setDevice(setup)
        setResult(await submitSystemCheck(attempt.id, {
          results: [
            { check: 'browser', passed: setup.desktopChrome },
            { check: 'screens', passed: setup.singleDisplay === true },
            { check: 'fullscreen', passed: setup.fullscreen },
          ],
        }))
        setConnected(true)
    } catch (cause)
    {
      setConnected(!(cause instanceof ApiError && cause.code === 'NETWORK_ERROR'))
      setError(cause instanceof Error ? cause.message : 'Could not submit your checks. Try again.')
    }
    finally
    {
      submitting.current = false
      setRunning(false)
    }
  }, [attempt, policy.requireFullscreen])


  useEffect(() => // Run checks on arrival if the attempt is still in the lobby and the fullscreen requirement is not needed or already satisfied
  {
    if (attempt?.status !== 'invited' || started.current)
        return
    // Entering fullscreen requires a click. The other checks can run on arrival.
    if (!policy.requireFullscreen || device.fullscreen || !document.fullscreenEnabled)
        void runChecks(false)

  }, [attempt, device.fullscreen, policy.requireFullscreen, runChecks])

  // Listen for fullscreen changes to update the state
useEffect(() =>
{
    function updateFullscreen()
    {
      setDevice(current => ({...current, fullscreen: Boolean(document.fullscreenElement)  }))
    }

    function goOffline()
    {
      setConnected(false)
    }

    async function checkConnection()
  {
      try
      {
        await getSystemCheckLobby(examId)
        setConnected(navigator.onLine)
      } 
    catch (cause)
      {
        setConnected(navigator.onLine && (cause instanceof ApiError && cause.code !== 'NETWORK_ERROR'))
      }
  }

    // Register listeners
    document.addEventListener('fullscreenchange', updateFullscreen)
    window.addEventListener('offline', goOffline)
    window.addEventListener('online', checkConnection)

    // Cleanup
    return () => {
      document.removeEventListener('fullscreenchange', updateFullscreen)
      window.removeEventListener('offline', goOffline)
      window.removeEventListener('online', checkConnection)
    }
}, [examId])

  if (!attempt || (attempt.status !== 'invited' && !ready))
  {
    return (
      <Notice tone="info" title="System check unavailable">
        {attempt
          ? 'This attempt is no longer in the lobby.'
          : 'An exam attempt is required. Open the lobby again once your attempt is available.'}
      </Notice>
    )
  }

 // check connection
  const required: Record<SystemCheckType, boolean> =
  {
    browser: policy.requireChrome,
    screens: policy.requireSingleDisplay,
    fullscreen: policy.requireFullscreen,
  }

  const needsFullscreen = policy.requireFullscreen && !device.fullscreen

  const promptFullscreen =  needsFullscreen && document.fullscreenEnabled && !running

  const canContinue = rulesAccepted && connected &&  (ready || (result?.passed && !needsFullscreen))

  const failedCount = result?.results.filter((item) => required[item.check] && !item.passed).length ?? 0
  
  const retry = <Button size="sm" onClick={() => void runChecks(true)}>Check again</Button>

  function checkRow(check: SystemCheckType, label: string, observed: boolean | undefined)
  {
    const item = result?.results.find((entry) => entry.check === check)
    const passed = check === 'fullscreen' ? observed : item?.passed ?? observed

    if (check === 'fullscreen' && promptFullscreen)
      return <CheckRow label={label} status="Action needed" action={<Button size="sm" onClick={() => void runChecks(true)}>Enable fullscreen</Button>} />

    if (running) return <CheckRow label={label} status="Checking" />

    if (!passed && !required[check]) return <CheckRow label={label} status="Not required" />

    const fix = check === 'screens' && observed === undefined
      ? 'Open the exam in a browser that can detect connected displays and try again.'
      : item?.fix ?? fallbackFixes[check]

    return <CheckRow label={label} status={passed ? 'Passed' : 'Failed'} fix={fix} />
  }

  return (
    <>
      {ready ? (
        <Notice tone="success" title="Ready for the waiting room" />
      ) : (
        <>
          <Panel padded={false}>
            <ul className="divide-y divide-line" aria-label="System checks" aria-busy={running}>
              {checkRow('browser', device.browserLabel, device.desktopChrome)}
              <CheckRow label="Screen size at least 1280 × 720" status={device.largeScreen ? 'Passed' : 'Recommended'} />
              {checkRow('screens', 'Single display detected', device.singleDisplay)}
              <CheckRow label="Stable connection to Evalune" status={connected ? 'Passed' : 'Failed'} fix="Reconnect to the internet and try again."/>
              {checkRow('fullscreen', 'Fullscreen permission', device.fullscreen)}
            </ul>
          </Panel>
          {(error || (result && !result.passed)) && (
            <div className="mt-4">
              {error ? (
                <Notice tone="error" title="System check could not be saved" action={retry}>{error}</Notice>
              ) : (
                <Notice tone="error" title={failedCount === 1 ? 'One check failed' : 'System checks failed'} action={retry}>
                  Fix the issue above to continue. The exam timer has not started.
                </Notice>
              )}
            </div>
          )}
        </>
      )}

      <Panel title="Privacy" className="mt-6">
        <p className="text-[14px] text-ink-2">
          During the exam, Evalune records fullscreen exits, tab and focus changes, blocked shortcuts, and connection events
          {examType === 'on_site' && ', plus whether you passed the location check (not your exact position)'}.
          Your teacher reviews these and decides any outcome.
        </p>
        <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 text-[14px]">
          <input type="checkbox" className="h-5 w-5 accent-ever" checked={rulesAccepted} onChange={(event) => setRulesAccepted(event.target.checked)} />
          I understand the exam rules
        </label>
      </Panel>

      <div className="mt-6 flex justify-end">
        <Button
          variant="primary"
          size="lg"
          disabled={!canContinue || routing}
          onClick={handleContinue}
        >
          {continueLabel()}
        </Button>
        {routingError && (
          <Notice
            tone="error"
            title="Could not continue"
            action={
              <Button disabled={!canContinue || routing} onClick={handleContinue}>
                Retry
              </Button>
            }
          >
            {routingError}
          </Notice>
        )}
      </div>
    </>
  )
}

type CheckStatus = 'Passed' | 'Failed' | 'Checking' | 'Not required' | 'Recommended' | 'Action needed'

function CheckRow({ label, status, fix, action }: { label: string; status: CheckStatus; fix?: string | null; action?: ReactNode })
{
  const tone = status === 'Passed' ? 'text-leaf' : status === 'Failed' ? 'text-oxide' : 'text-muted'
  
  return (
    <li className="flex items-start gap-3 px-5 py-3.5">
      { status === 'Checking' ? (
        <span className="mt-0.5 flex w-[18px] shrink-0 text-muted"><Spinner /></span>
        ) : (
        <Icon name={status === 'Passed' ? 'check' : status === 'Failed' ? 'x' : 'info'} className={tone} />
        )
      }
      <div className="min-w-0 flex-1">
        <p className="text-[14px]">{label}</p>
        {status === 'Failed' && fix && <p className="text-meta text-oxide">{fix}</p>}
      </div>
      {action ?? <span className={tone + ' text-right text-meta'}>{status}</span>}
    </li>
  )
}

const fallbackFixes: Record<SystemCheckType, string> = {
  browser: 'Open the exam using desktop Google Chrome.',
  screens: 'Disconnect additional displays and try again.',
  fullscreen: 'Enable fullscreen and try again.',
}
