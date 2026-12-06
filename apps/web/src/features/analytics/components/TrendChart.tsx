import { Panel } from '@evalune/ui'
import type { AnalyticsTrendPoint } from '@evalune/contracts'
import { CartesianGrid, LabelList, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatDay, formatPercent } from '../analytics-format'
import { ChartTooltip } from './ChartTooltip'

interface TrendChartProps {
    points: AnalyticsTrendPoint[]
    group: string | null
}

/**
 * The design's "Average by quiz": this teacher's exams in the same group, oldest first, against the running
 * average of those exams (the design's "Department" line has no data source, G13). Two series: legend, direct
 * label on the current exam, and a dashed second line so identity is never colour alone.
 */
export function TrendChart({ points, group }: TrendChartProps) {
    const data = points.map((point, index) => ({ ...point, label: `#${index + 1}` }))
    const title = group ? `Average by exam · ${group}` : 'Average by exam'

    return (
        <Panel title={title}>
            {points.length < 2 ? (
                <p className="analytics-empty">
                    The trend appears once this group has another closed exam in the chosen dates.
                </p>
            ) : (
                <figure className="analytics-chart" aria-label={`${title}: average score of ${points.length} exams`}>
                    <ResponsiveContainer width="100%" height={240}>
                        <LineChart data={data} margin={{ top: 20, right: 24, bottom: 0, left: -24 }}>
                            <CartesianGrid stroke="var(--line)" vertical={false} />
                            <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={{ stroke: 'var(--line)' }} tickLine={false} />
                            <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                            <Tooltip
                                cursor={{ stroke: 'var(--line-strong)' }}
                                content={<ChartTooltip format={(row: (typeof data)[number]) => [
                                    `${row.title}${row.current ? ' (this exam)' : ''}`,
                                    formatDay(row.date),
                                    `Average ${formatPercent(row.averagePercent)}`,
                                    `Running average ${formatPercent(row.runningAveragePercent)}`,
                                ]} />}
                            />
                            <Legend iconType="plainline" wrapperStyle={{ fontSize: 13, color: 'var(--muted)' }} />
                            <Line
                                type="monotone"
                                dataKey="averagePercent"
                                name="This exam's average"
                                stroke="var(--chart-1)"
                                strokeWidth={2}
                                dot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface)', fill: 'var(--chart-1)' }}
                                activeDot={{ r: 5 }}
                                connectNulls
                                isAnimationActive={false}
                            >
                                <LabelList
                                    dataKey="averagePercent"
                                    content={({ x, y, value, index }) =>
                                        data[index as number]?.current ? (
                                            <text x={Number(x)} y={Number(y) - 10} textAnchor="middle" fontSize={12} fill="var(--graphite)">
                                                {formatPercent(value as number | null)}
                                            </text>
                                        ) : null}
                                />
                            </Line>
                            <Line
                                type="monotone"
                                dataKey="runningAveragePercent"
                                name="Running average"
                                stroke="var(--chart-2)"
                                strokeWidth={2}
                                strokeDasharray="5 4"
                                dot={false}
                                connectNulls
                                isAnimationActive={false}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                    <details className="analytics-chart__table">
                        <summary>Show as table</summary>
                        <table>
                            <thead><tr><th scope="col">#</th><th scope="col">Exam</th><th scope="col">Date</th><th scope="col">Average</th><th scope="col">Running average</th></tr></thead>
                            <tbody>
                                {data.map((point) => (
                                    <tr key={point.examId} aria-current={point.current || undefined}>
                                        <td>{point.label}</td>
                                        <td>{point.title}{point.current ? ' (this exam)' : ''}</td>
                                        <td>{formatDay(point.date)}</td>
                                        <td>{formatPercent(point.averagePercent)}</td>
                                        <td>{formatPercent(point.runningAveragePercent)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </details>
                </figure>
            )}
        </Panel>
    )
}
