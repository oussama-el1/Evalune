import { Icon } from '@evalune/ui'
import type { AnalyticsKpis } from '@evalune/contracts'
import { formatNumber, formatPercent } from '../analytics-format'

interface AnalyticsSummaryProps {
    kpis: AnalyticsKpis
    passRatio: number
}

/** The four headline numbers of the design, plus alerts. */
export function AnalyticsSummary({ kpis, passRatio }: AnalyticsSummaryProps) {
    const delta = kpis.passRateDelta
    return (
        <dl className="analytics-summary">
            <div className="analytics-summary__item">
                <dt><Icon name="analytics" size={14} />Average</dt>
                <dd>
                    {kpis.averageScore === null
                        ? '–'
                        : `${formatNumber(kpis.averageScore)} / ${formatNumber(kpis.averageMaxScore ?? 0)}`}
                </dd>
                <p>{formatPercent(kpis.averagePercent)} · {kpis.includedCount} of {kpis.submittedCount} submitted</p>
            </div>

            <div className="analytics-summary__item">
                <dt><Icon name="target" size={14} />Median</dt>
                <dd>{formatPercent(kpis.medianPercent)}</dd>
                <p>Range {formatPercent(kpis.lowestPercent)} – {formatPercent(kpis.highestPercent)}</p>
            </div>

            <div className="analytics-summary__item">
                <dt><Icon name="check" size={14} />Pass rate</dt>
                <dd>{formatPercent(kpis.passRate)}</dd>
                <p className={delta !== null && delta < 0 ? 'analytics-summary__drop' : undefined}>
                    {delta === null
                        ? `Pass mark ${Math.round(passRatio * 100)}%`
                        : `${delta >= 0 ? '+' : ''}${formatNumber(delta)} pts vs previous exam`}
                </p>
            </div>

            <div className="analytics-summary__item">
                <dt><Icon name="clock" size={14} />Avg time</dt>
                <dd>{kpis.averageTimeMinutes === null ? '–' : `${Math.round(kpis.averageTimeMinutes)} min`}</dd>
                <p>
                    {kpis.alertCount === 0
                        ? 'No integrity alerts'
                        : `${kpis.alertCount} integrity alert${kpis.alertCount === 1 ? '' : 's'} (${kpis.attemptsWithAlerts} student${kpis.attemptsWithAlerts === 1 ? '' : 's'})`}
                </p>
            </div>
        </dl>
    )
}
