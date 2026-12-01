import { Icon } from '@evalune/ui'
import type { AnalyticsExamDetail } from '../analytics-types'

interface AnalyticsSummaryProps {
    analytics: AnalyticsExamDetail
}

export function AnalyticsSummary({analytics}: AnalyticsSummaryProps) {
    return (
        <dl className="analytics-summary">
            <div className="analytics-summary__item">
                <dt>
                    <Icon name="analytics" size={14} />
                    Average
                </dt>
                <dd>
                    {analytics.averageScore} / {analytics.maximumScore}
                </dd>
            </div>

            <div className="analytics-summary__item">
                <dt>
                    <Icon name="target" size={14} />
                    Median
                </dt>
                <dd>{analytics.medianScore}</dd>
            </div>

            <div className="analytics-summary__item">
                <dt>
                    <Icon name="check" size={14} />
                    Pass rate
                </dt>
                <dd>{analytics.passRate}%</dd>
                <p>+{analytics.passRateDelta} pts vs Quiz 2</p>
            </div>

            <div className="analytics-summary__item">
                <dt>
                    <Icon name="clock" size={14} />
                    Avg time
                </dt>
                <dd>{analytics.averageTimeMinutes} min</dd>
            </div>
        </dl>
    )
}
