import { Panel } from '@evalune/ui'
import type { AnalyticsScoreBand } from '@evalune/contracts'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChartTooltip } from './ChartTooltip'

interface ScoreDistributionChartProps {
    bands: AnalyticsScoreBand[]
}

/** One series (students per 10% band): one hue, no legend; the panel title names it. */
export function ScoreDistributionChart({ bands }: ScoreDistributionChartProps) {
    const total = bands.reduce((sum, band) => sum + band.count, 0)
    const data = bands.map((band) => ({ label: band.label.replace('%', ''), full: band.label, count: band.count }))

    return (
        <Panel title="Score distribution">
            {total === 0 ? (
                <p className="analytics-empty">No counted student with these filters.</p>
            ) : (
                <figure className="analytics-chart" aria-label={`Students per score band, ${total} in total`}>
                    <ResponsiveContainer width="100%" height={220}>
                        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -24 }} barCategoryGap={2}>
                            <CartesianGrid stroke="var(--line)" vertical={false} />
                            <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={{ stroke: 'var(--line)' }} tickLine={false} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                            <Tooltip
                                cursor={{ fill: 'var(--surface-2)' }}
                                content={<ChartTooltip format={(row: (typeof data)[number]) => [`${row.full}`, `${row.count} student${row.count === 1 ? '' : 's'}`]} />}
                            />
                            <Bar dataKey="count" name="Students" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={36} />
                        </BarChart>
                    </ResponsiveContainer>
                    <figcaption className="analytics-chart__caption">% of the maximum score · students per band</figcaption>
                    <details className="analytics-chart__table">
                        <summary>Show as table</summary>
                        <table>
                            <thead><tr><th scope="col">Score</th><th scope="col">Students</th></tr></thead>
                            <tbody>{bands.map((band) => <tr key={band.label}><td>{band.label}</td><td>{band.count}</td></tr>)}</tbody>
                        </table>
                    </details>
                </figure>
            )}
        </Panel>
    )
}
