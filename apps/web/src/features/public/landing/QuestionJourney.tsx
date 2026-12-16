import { useEffect, useState } from 'react'
import { cx, Icon } from '@evalune/ui'
import { DECISION_AT, LOOP_MS, STAGES, stageAt, stageByKey, suggestion, type Stage, type StageKey } from './journey-script'
import { ExamStage, GradingStage, ImportStage, ResultsStage } from './journey-stages'
import { useInView, usePrefersReducedMotion } from './motion'

/*
 * The hero demo: one exam question from the Word file to the published grade, in four short
 * screens. It plays only while on screen, can be paused or jumped, and with reduced motion it
 * starts paused on the grading screen. In the grading screen the visitor can pick the score.
 */

const TICK_MS = 100
const STILL_FRAME = stageByKey('grading').complete

function useDemoClock() {
  const reduced = usePrefersReducedMotion()
  const [ref, inView] = useInView<HTMLElement>({ rootMargin: '80px' })
  const [playing, setPlaying] = useState(!reduced)
  const [t, setT] = useState(reduced ? STILL_FRAME : 0)

  useEffect(() => {
    if (!playing || !inView) return
    const id = window.setInterval(() => setT((value) => (value + TICK_MS) % LOOP_MS), TICK_MS)
    return () => window.clearInterval(id)
  }, [playing, inView])

  return { ref, t, setT, playing, setPlaying }
}

export function QuestionJourney() {
  const { ref, t, setT, playing, setPlaying } = useDemoClock()
  const [chosen, setChosen] = useState<number | null>(null)
  const stage = stageAt(t)
  const u = t - stage.start

  // A new loop starts with the AI suggestion again.
  useEffect(() => {
    if (t === 0) setChosen(null)
  }, [t])

  const gradingTime = t - stageByKey('grading').start
  const decided = chosen ?? (gradingTime >= DECISION_AT ? suggestion.score : null)

  function choose(score: number) {
    setChosen(score)
    if (gradingTime < DECISION_AT) setT(stageByKey('grading').start + DECISION_AT)
  }

  function jump(key: StageKey) {
    const target = stageByKey(key)
    setT(playing ? target.start : target.complete)
  }

  return (
    <figure ref={ref} className="relative">
      <div className="rounded-[18px] border border-ink/15 bg-surface p-2 shadow-[0_1px_0_rgb(16_40_33/0.04),0_30px_60px_-30px_rgb(16_40_33/0.25)]">
        <div className="flex items-center justify-between px-3 pb-2.5 pt-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
          <span>Networks final · Question 3</span>
          <span key={stage.key} className="lp-enter">{stage.view}</span>
        </div>

        <div className="relative h-[540px] overflow-hidden rounded-[12px] border border-dashed border-ink/15 bg-canvas/50 p-3.5 sm:h-[430px] sm:p-5">
          <div key={stage.key} className="lp-enter h-full">
            <StageScreen stage={stage} u={u} decided={decided} onChoose={choose} />
          </div>
        </div>

        <p className="min-h-[44px] px-3 pb-1.5 pt-3 text-[13px] leading-snug text-ink-2">{stage.caption}</p>
      </div>

      <StageBar t={t} stage={stage} playing={playing} onPlay={() => setPlaying((value) => !value)} onJump={jump} />

      <figcaption className="sr-only">
        One exam question followed from start to end: Evalune reads it from a Word file and the teacher confirms it;
        a student answers it in fullscreen while every change is saved on the server; AI suggests a score with a
        reason and the teacher decides; the student then sees the score for every question.
      </figcaption>
    </figure>
  )
}

function StageScreen({ stage, u, decided, onChoose }: {
  stage: Stage
  u: number
  decided: number | null
  onChoose: (score: number) => void
}) {
  if (stage.key === 'import') return <ImportStage u={u} />
  if (stage.key === 'exam') return <ExamStage u={u} />
  if (stage.key === 'grading') return <GradingStage u={u} decided={decided} onChoose={onChoose} />
  return <ResultsStage u={u} questionThree={decided ?? suggestion.score} />
}

function StageBar({ t, stage, playing, onPlay, onJump }: {
  t: number
  stage: Stage
  playing: boolean
  onPlay: () => void
  onJump: (key: StageKey) => void
}) {
  return (
    <div className="mt-4 flex items-start gap-3">
      <button
        type="button"
        onClick={onPlay}
        aria-label={playing ? 'Pause the demo' : 'Play the demo'}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-ink/15 bg-surface text-ink transition-colors hover:border-ink/40"
      >
        {playing ? (
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 2v8M9 2v8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        ) : (
          <Icon name="play" size={14} />
        )}
      </button>

      <div className="grid flex-1 grid-cols-4 gap-2" role="group" aria-label="Demo steps">
        {STAGES.map((item, index) => {
          const end = STAGES[index + 1]?.start ?? LOOP_MS
          const progress = Math.min(1, Math.max(0, (t - item.start) / (end - item.start)))
          const current = item.key === stage.key
          return (
            <button key={item.key} type="button" onClick={() => onJump(item.key)} aria-pressed={current} className="group text-left">
              <span className="block h-[3px] overflow-hidden rounded-full bg-ink/10">
                <span className="block h-full rounded-full bg-ink transition-[width] duration-100 ease-linear" style={{ width: `${progress * 100}%` }} />
              </span>
              <span className={cx('mt-2 block font-mono text-[11px] uppercase tracking-[0.12em] transition-colors', current ? 'text-ink' : 'text-muted group-hover:text-ink')}>
                <span className="hidden sm:inline">{String(index + 1).padStart(2, '0')} </span>{item.label}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
