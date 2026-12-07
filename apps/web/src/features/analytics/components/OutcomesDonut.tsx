import { useState } from 'react'
import { Panel } from '@evalune/ui'
import type { AnalyticsOutcomes } from '@evalune/contracts'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { ChartTooltip } from './ChartTooltip'

interface OutcomesDonutProps {
    outcomes: AnalyticsOutcomes
    /** The pass mark as a share of the maximum (0.5). */
    passRatio: number
}

/**
 * Pie chart (donut) of the submitted attempts: passed, failed, and not counted by the filter. Each slice is named
 * in the legend with its count, so colour is never the only cue; hovering or focusing a legend row highlights it.
 */
export function OutcomesDonut({ outcomes, passRatio }: OutcomesDonutProps) {
    const [active, setActive] = useState<number | null>(null)
    const passMark = `${Math.round(passRatio * 100)}%`
    const slices = [
        { key: 'passed', name: `Passed (≥ ${passMark})`, value: outcomes.passed, color: 'var(--chart-1)' },
        { key: 'failed', name: `Below ${passMark}`, value: outcomes.failed, color: 'var(--chart-4)' },
        { key: 'excluded', name: 'Not counted (filter)', value: outcomes.excluded, color: 'var(--line-strong)' },
    ].filter((slice) => slice.key !== 'excluded' || slice.value > 0)
    const total = slices.reduce((sum, slice) => sum + slice.value, 0)
    const percent = (value: number) => (total === 0 ? '–' : `${Math.round((value / total) * 100)}%`)

    return (
        <Panel title="Outcomes">
            {total === 0 ? (
                <p className="analytics-empty">No submitted attempt yet.</p>
            ) : (
                <figure className="analytics-donut" aria-label={`Outcomes of ${total} submitted attempts`}>
                    <div className="analytics-donut__chart">
                        <ResponsiveContainer width="100%" height={180}>
                            <PieChart>
                                <Pie
                                    data={slices}
                                    dataKey="value"
                                    nameKey="name"
                                    innerRadius={52}
                                    outerRadius={80}
                                    paddingAngle={slices.filter((slice) => slice.value > 0).length > 1 ? 2 : 0}
                                    stroke="var(--surface)"
                                    isAnimationActive={false}
                                    onMouseEnter={(_, index) => setActive(index)}
                                    onMouseLeave={() => setActive(null)}
                                >
                                    {slices.map((slice, index) => (
                                        <Cell key={slice.key} fill={slice.color} fillOpacity={active === null || active === index ? 1 : 0.35} />
                                    ))}
                                </Pie>
                                <Tooltip content={<ChartTooltip format={(row: (typeof slices)[number]) => [row.name, `${row.value} attempt${row.value === 1 ? '' : 's'} · ${percent(row.value)}`]} />} />
                            </PieChart>
                        </ResponsiveContainer>
                        <p className="analytics-donut__center" aria-hidden="true">
                            <strong>{percent(outcomes.passed)}</strong>
                            <span>passed</span>
                        </p>
                    </div>
                    <ul className="analytics-donut__legend">
                        {slices.map((slice, index) => (
                            <li
                                key={slice.key}
                                tabIndex={0}
                                className={active !== null && active !== index ? 'is-dimmed' : undefined}
                                onMouseEnter={() => setActive(index)}
                                onMouseLeave={() => setActive(null)}
                                onFocus={() => setActive(index)}
                                onBlur={() => setActive(null)}
                            >
                                <span className="analytics-donut__swatch" style={{ background: slice.color }} aria-hidden="true" />
                                <span className="analytics-donut__name">{slice.name}</span>
                                <span className="analytics-donut__value">{slice.value} · {percent(slice.value)}</span>
                            </li>
                        ))}
                    </ul>
                </figure>
            )}
        </Panel>
    )
}
