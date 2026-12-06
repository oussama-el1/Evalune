interface ChartTooltipProps<Row> {
    active?: boolean
    payload?: { payload: Row }[]
    format: (row: Row) => string[]
}

/** The hover card of every analytics chart: text inks on the surface, never the series colour. */
export function ChartTooltip<Row>({ active, payload, format }: ChartTooltipProps<Row>) {
    const row = active ? payload?.[0]?.payload : undefined
    if (!row) return null
    const [title, ...lines] = format(row)
    return (
        <div className="analytics-tooltip">
            <p className="analytics-tooltip__title">{title}</p>
            {lines.map((line) => <p key={line}>{line}</p>)}
        </div>
    )
}
