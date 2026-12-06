import { useEffect, useState } from 'react'

/** Design (TeacherShortAnswerReview): the reason appears 3 characters every 18 ms, like someone typing. */
const CHARACTERS_PER_TICK = 3
const TICK_MS = 18

function prefersReducedMotion(): boolean {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Types `text` out again whenever `replayKey` changes and returns the part shown so far.
 * Shows the whole text at once when `animate` is false or the user asked for reduced motion.
 */
export function useTypewriter(text: string, replayKey: string, animate: boolean): string {
    const [shownLength, setShownLength] = useState(animate ? 0 : text.length)

    useEffect(() => {
        if (!animate || prefersReducedMotion()) {
            setShownLength(text.length)
            return
        }

        let shown = 0
        setShownLength(0)
        const timer = setInterval(() => {
            shown = Math.min(shown + CHARACTERS_PER_TICK, text.length)
            setShownLength(shown)
            if (shown >= text.length) clearInterval(timer)
        }, TICK_MS)
        return () => clearInterval(timer)
    }, [text, replayKey, animate])

    return text.slice(0, shownLength)
}
