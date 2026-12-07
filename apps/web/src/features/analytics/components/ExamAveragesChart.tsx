import { Panel } from '@evalune/ui'
import type { AnalyticsExamSummary } from '@evalune/contracts'
import { useNavigate } from 'react-router'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatDay, formatPercent } from '../analytics-format'
import { ChartTooltip } from './ChartTooltip'

/** At most this many exams on the chart (the newest); the list below has them all. */
const MAX_EXAMS = 12

/**
 * Average score and pass rate of the listed exams, oldest to newest. Clicking a bar opens that exam's analytics
 * with the same filters.
 */
export function ExamAveragesChart({ exams, search }: { exams: AnalyticsExamSummary[]; search: string }) {
    const navigate = useNavigate()
    const data = exams
        .slice(0, MAX_EXAMS)
        .reverse()
        .map((exam, index) => ({ ...exam, label: `#${index + 1}` }))
    const withNumbers = data.filter((exam) => exam.averagePercent !== null)
    const open = (index: number | string | null | undefined) => {
        const row = index === null || index === undefined ? undefined : data[Number(index)]
        if (row) navigate(`/teacher/exams/${row.id}/analytics${search}`)
    }

    return (
        <Panel title="Average and pass rate by exam">
            {withNumbers.length === 0 ? (
                <p className="analytics-empty">No graded attempt in these exams yet.</p>
            ) : (
                <figure className="analytics-chart" aria-label={`Average score and pass rate of ${data.length} exams`}>
                    <ResponsiveContainer width="100%" height={240}>
                        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -24 }} barGap={2} style={{ cursor: 'pointer' }} onClick={(state) => open(state?.activeIndex)}>
                            <CartesianGrid stroke="var(--line)" vertical={false} />
                            <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={{ stroke: 'var(--line)' }} tickLine={false} />
                            <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: 'var(--muted)' }} axisLine={false} tickLine={false} />
                            <Tooltip
                                cursor={{ fill: 'var(--surface-2)' }}
                                content={<ChartTooltip format={(row: (typeof data)[number]) => [
                                    row.title,
                                    [row.group, formatDay(row.windowStartsAt)].filter(Boolean).join(' · '),
                                    `Average ${formatPercent(row.averagePercent)}`,
                                    `Pass rate ${formatPercent(row.passRate)}`,
                                    `${row.submittedCount}/${row.studentCount} submitted${row.provisional ? ' · provisional' : ''}`,
                                    'Click to open',
                                ]} />}
                            />
                            <Legend wrapperStyle={{ fontSize: 13, color: 'var(--muted)' }} />
                            <Bar dataKey="averagePercent" name="Average" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                            <Bar dataKey="passRate" name="Pass rate" fill="var(--chart-2)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                        </BarChart>
                    </ResponsiveContainer>
                    <figcaption className="analytics-chart__caption">Oldest to newest · click a bar to open the exam</figcaption>
                    <details className="analytics-chart__table">
                        <summary>Show as table</summary>
                        <table>
                            <thead><tr><th scope="col">#</th><th scope="col">Exam</th><th scope="col">Date</th><th scope="col">Average</th><th scope="col">Pass rate</th></tr></thead>
                            <tbody>
                                {data.map((exam) => (
                                    <tr key={exam.id}>
                                        <td>{exam.label}</td>
                                        <td>{exam.title}</td>
                                        <td>{formatDay(exam.windowStartsAt)}</td>
                                        <td>{formatPercent(exam.averagePercent)}</td>
                                        <td>{formatPercent(exam.passRate)}</td>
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
