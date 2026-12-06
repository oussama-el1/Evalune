import { useEffect, useState } from "react"
import { Link, useParams } from "react-router"
import { getRoomCode } from "../location/api"
import { clearInterval } from "timers"
import { RoomCodeResponse } from "@evalune/contracts"


const CODE_TIMEOUT_SEC = 60


export interface TeacherProjectorRoomCodeProps {
  examId?: string
  examTitle?: string
  examMeta?: string
}



export function TeacherProjectorRoomCode()
{
    const [code , setCode] = useState<string>('------')
    const [stats, setStats] = useState<RoomCodeResponse['stats']>()
    const [secondsLeft , setSecondsLeft] = useState(CODE_TIMEOUT_SEC)
    const [hidden , setHidden] = useState<boolean>(false)
    const [loading , setLoading] = useState<boolean>(false)
    const [error , setError] = useState<string | null>('')
    const { examId } = useParams<{ examId : string }>();
    const [examTitle, setExamTitle] = useState('Room code')

     useEffect(() =>
    {
        let cancelled = false

        async function  fetchCode()
        {
            try
            {
                setLoading(true);
                const data = await getRoomCode(examId!)
                if (cancelled === true)
                    return
                setCode(data.code);
                setExamTitle(data.examTitle ?? 'Room code')
                setStats(data.stats)
                setSecondsLeft(data.expiresInSeconds)
                setError(null)
            }
            catch (err)
            {
                if (!cancelled)
                {
                    const msg = err instanceof Error ? err.message : 'Room code verification is not enabled'
                    setError(msg)
                }
            }
            finally
            {
                if (!cancelled)
                    setLoading(false)
            }
        }
        fetchCode()

        const timer  = window.setInterval(() => {
            setSecondsLeft((prev) => {
                if (prev <= 1)
                {
                    fetchCode() // that why useCallback is better , it prevent creatin another instance of an fucntion
                    return 60
                }
                return prev - 1
        })
        }, 1000)

        return () => {cancelled = true; window.clearInterval(timer)}
    }, [examId])


        const radius = 54
        const circumference = 2 * Math.PI * radius
        const examMeta = stats

        const timeWindow = examMeta?.windowStartsAt && examMeta?.windowEndsAt ?
                           `${new Date(examMeta?.windowStartsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – ${new Date(examMeta.windowEndsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : null

    const info_label = [ examMeta?.group, examMeta?.durationMinutes ? `${examMeta.durationMinutes} min` : null, timeWindow,]
    .filter(Boolean)
    .join(' · ')

    function  toggleScreen()
    {
        if (!document.fullscreenElement)
            document.documentElement.requestFullscreen?.().catch(() => {})
        else
            document.exitFullscreen?.().catch(() => {})
    }

    return (
        <div className="flex min-h-dvh flex-col bg-surface font-sans">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3 sm:h-20 sm:px-10 sm:py-0">
            <div className="flex items-center gap-3">
            {/* Evalune Doorway Brand Logo */}
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <g id="mark-doorway">
                <path
                    d="M6 28V13a10 10 0 0 1 20 0v3"
                    stroke="var(--evergreen)"
                    strokeWidth="3.25"
                    strokeLinecap="square"
                />
                </g>
                <g id="mark-check">
                <path
                    d="M12 20.5l4.5 4.5L28 13.5"
                    stroke="var(--evergreen-700)"
                    strokeWidth="3.25"
                    strokeLinecap="square"
                    strokeLinejoin="miter"
                />
                </g>
            </svg>
            <div>
                <p className="font-semibold text-[18px] text-graphite">{examTitle}</p>
                <p className="text-muted text-[15px]">{info_label}</p>
            </div>
            </div>
            <div className="flex flex-wrap gap-2">
            {/* Hide / Show Code Toggle */}
            <button
                onClick={() => setHidden((h) => !h)}
                className="inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-[background,border,transform,color] duration-150 ease-out bg-surface text-ink border border-line-strong hover:bg-surface-2 hover:border-ink-2/40 h-10 px-4 text-[14px] gap-2"
            >
                {hidden ? (
                <>
                    <svg
                    width="18"
                    height="18"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="square"
                    strokeLinejoin="round"
                    className="shrink-0"
                    aria-hidden="true"
                    >
                    <path d="M2.5 10s3-5.5 7.5-5.5S17.5 10 17.5 10s-3 5.5-7.5 5.5S2.5 10 2.5 10zM10 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
                    </svg>
                    Show code
                </>
                ) : (
                <>
                    <svg
                    width="18"
                    height="18"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="square"
                    strokeLinejoin="round"
                    className="shrink-0"
                    aria-hidden="true"
                    >
                    <path d="M3 3l14 14M8 5a6.6 6.6 0 0 1 2-.5c4.5 0 7.5 5.5 7.5 5.5a13 13 0 0 1-2 2.6M5.3 6.6A13 13 0 0 0 2.5 10s3 5.5 7.5 5.5c1 0 1.9-.2 2.7-.6" />
                    </svg>
                    Hide code
                </>
                )}
            </button>
            {/* Fullscreen Button */}
            <button
                onClick={toggleScreen}
                className="inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-[background,border,transform,color] duration-150 ease-out bg-surface text-ink border border-line-strong hover:bg-surface-2 hover:border-ink-2/40 h-10 px-4 text-[14px] gap-2"
            >
                <svg
                width="18"
                height="18"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="square"
                strokeLinejoin="round"
                className="shrink-0"
                aria-hidden="true"
                >
                <path d="M3.5 7.5v-4h4M16.5 7.5v-4h-4M3.5 12.5v4h4M16.5 12.5v4h-4" />
                </svg>
                Fullscreen
            </button>
            {/* Monitor Link */}
            <Link
                to={`/teacher/exams/${examId}/monitor`}
                className="inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-colors duration-150 bg-surface text-ink border border-line-strong hover:bg-surface-2 h-10 px-4 text-[14px] gap-2"
            >
                <svg
                width="16"
                height="16"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="square"
                strokeLinejoin="round"
                className="shrink-0"
                aria-hidden="true"
                >
                <path d="M12 5l-5 5 5 5" />
                </svg>
                Monitor
            </Link>
            </div>
        </header>
        {/* Main Content */}
        <main id="main" tabIndex={-1} className="grid flex-1 place-items-center px-10 outline-none">
            <div className="text-center">
            <p className="text-[22px] text-muted">Enter this room code in Evalune</p>
            {error ? (
                <div className="mt-6 rounded-xl border border-line bg-surface p-6 max-w-md mx-auto">
                <p className="text-[16px] font-medium text-graphite">{error}</p>
                </div>
            ) : (
                <>
                <p
                    aria-live="polite"
                    className="mt-6 font-mono text-[min(18vw,180px)] font-medium tracking-[0.08em] leading-none tnum text-graphite"
                >
                    { loading ? '••• •••' : hidden ? '••• •••' : code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code}
                </p>
                <div className="mt-10 flex items-center justify-center gap-5">
                    <svg
                    width="128"
                    height="128"
                    viewBox="0 0 128 128"
                    role="img"
                    aria-label={`Code changes in ${secondsLeft} seconds`}
                    >
                    <circle cx="64" cy="64" r={radius} fill="none" stroke="var(--line)" strokeWidth="8" />
                    <circle
                        cx="64"
                        cy="64"
                        r={radius}
                        fill="none"
                        stroke={secondsLeft <= 10 ? 'var(--signal)' : 'var(--evergreen)'}
                        strokeWidth="8"
                        strokeDasharray={circumference}
                        strokeDashoffset={circumference * (1 - secondsLeft / 60)}
                        transform="rotate(-90 64 64)"
                        className="transition-[stroke-dashoffset] duration-1000 ease-linear"
                    />
                    <text
                        x="64"
                        y="72"
                        textAnchor="middle"
                        fontFamily="IBM Plex Mono"
                        fontSize="26"
                        fill="var(--graphite)"
                    >
                        {secondsLeft}
                    </text>
                    </svg>
                    <p className="text-left text-[18px] text-muted max-w-[260px]">
                        The code changes every 60 seconds. Codes shared outside the room expire quickly.
                    </p>
                </div>
                </>
            )}
            </div>
        </main>
        {/* Footer */}
        <footer className="flex justify-center gap-10 border-t border-line py-5 text-[18px]">
            <span>
            <span className="font-mono font-medium text-graphite">{stats?.checkedIn}</span>{' '}
            <span className="text-muted">checked in</span>
            </span>
            <span>
            <span className="font-mono font-medium text-graphite">{stats?.waiting}</span>{' '}
            <span className="text-muted">waiting</span>
            </span>
            <span>
            <span className="font-mono font-medium text-graphite">{stats?.invited}</span>{' '}
            <span className="text-muted">invited</span>
            </span>
        </footer>
        </div>
    )
}
