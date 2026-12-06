export interface StudentPosition {
  dx: number
  dy: number
  inside: boolean
}

export interface MapRadiusProps {
  radius?: number
  locationName?: string
  student?: StudentPosition
  className?: string
}

export function MapRadius({
  radius,
  locationName,
  student,
  className = '',
}: MapRadiusProps) {
  // Linear scale: 50m -> r=30px, 500m -> r=111px
  const r = radius === undefined ? 48 : 30 + (radius - 50) * 0.18
  const ariaDesc = radius === undefined ? `Illustration of the exam area around ${locationName ?? 'the exam location'}`
  : `Map with a ${radius}-metre radius around ${locationName ?? 'the exam location'}`

  return (
    <svg
      viewBox="0 0 400 240"
      className={`w-full rounded-lg border border-line bg-[#EEF1EF] ${className}`}
      role="img"
      aria-label={ariaDesc}
    >
      <g id="map-streets" stroke="#fff" strokeWidth="10">
        <path d="M0 70h400M0 170h400M120 0v240M290 0v240" />
        <path d="M0 230L400 20" strokeWidth="6" />
      </g>
      <g id="map-blocks" fill="#E1E6E3">
        <rect x="140" y="88" width="60" height="62" />
        <rect x="214" y="90" width="60" height="30" />
        <rect x="214" y="128" width="60" height="26" />
        <rect x="20" y="88" width="84" height="62" />
        <rect x="310" y="88" width="76" height="62" />
      </g>
      <g id="map-radius">
        <circle
          cx="200"
          cy="120"
          r={r}
          fill="var(--evergreen)"
          fillOpacity=".10"
          stroke="var(--evergreen)"
          strokeWidth="1.5"
          strokeDasharray="4 3"
          className="transition-all duration-200"
        />
      </g>
      <g id="map-pin" transform="translate(200 120)">
        <path
          d="M0 0c-8-10-12-15-12-21a12 12 0 0 1 24 0c0 6-4 11-12 21z"
          fill="var(--evergreen)"
        />
        <circle cy="-21" r="4" fill="#fff" />
      </g>
      {student && (
        <g id="map-student" transform={`translate(${200 + student.dx} ${120 + student.dy})`}>
          <circle
            r="7"
            fill={student.inside ? 'var(--leaf)' : 'var(--oxide)'}
            stroke="#fff"
            strokeWidth="2"
          />
          <circle
            r="16"
            fill="none"
            stroke={student.inside ? 'var(--leaf)' : 'var(--oxide)'}
            strokeOpacity=".3"
          />
        </g>
      )}
      <text x="12" y="228" fontSize="10" fill="var(--muted)" fontFamily="IBM Plex Mono">
        {radius} m
      </text>
    </svg>
  )
}
