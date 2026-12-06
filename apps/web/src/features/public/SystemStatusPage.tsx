import { Chip, type ChipTone, type IconName } from '@evalune/ui'

/* SystemStatus, route /status. Will show `GET /api/v1/status` (owner: Member 4, response schema
   still pending in docs/api/openapi.yaml). Until that route exists, every service is "unknown":
   a status page must never claim "Operational" without checking. */

export type ServiceState = 'operational' | 'degraded' | 'down' | 'unknown'
export type ServiceStatus = { name: string; state: ServiceState }

const stateDisplay: Record<ServiceState, { label: string; tone: ChipTone; icon: IconName }> = {
  operational: { label: 'Operational', tone: 'success', icon: 'check' },
  degraded: { label: 'Degraded', tone: 'warning', icon: 'alert' },
  down: { label: 'Down', tone: 'error', icon: 'x' },
  unknown: { label: 'Not monitored yet', tone: 'neutral', icon: 'clock' },
}

/** The services shown, from the prototype. Replaced by the API response once it exists. */
const services: ServiceStatus[] = [
  { name: 'Exam sessions', state: 'unknown' },
  { name: 'Autosave and timer', state: 'unknown' },
  { name: 'Import and grading suggestions', state: 'unknown' },
  { name: 'Sign-in (Google, 42, email)', state: 'unknown' },
]

export function SystemStatusList({ services }: { services: ServiceStatus[] }) {
  return (
    <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
      {services.map((service) => {
        const display = stateDisplay[service.state]
        return (
          <li key={service.name} className="flex min-h-12 items-center justify-between gap-4 px-4 py-2 text-[14px]">
            {service.name}
            <Chip tone={display.tone} icon={display.icon}>{display.label}</Chip>
          </li>
        )
      })}
    </ul>
  )
}

export function SystemStatusPage() {
  const monitored = services.some((service) => service.state !== 'unknown')
  return (
    <div className="mx-auto max-w-[560px]">
      <title>System status · Evalune</title>
      <h1 className="text-title font-semibold">System status</h1>
      {!monitored && (
        <p className="mt-2 text-[14px] text-muted">
          Live checks appear here once monitoring is connected. If something is not working, your saved answers are safe
          on the server.
        </p>
      )}
      <div className="mt-6">
        <SystemStatusList services={services} />
      </div>
    </div>
  )
}
