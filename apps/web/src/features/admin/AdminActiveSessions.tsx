import { useEffect, useState } from 'react'
import type { AdminActiveSessionsResponse } from '@evalune/contracts'
import { EmptyState, Icon, PageHeader, Panel } from '@evalune/ui'
import { getAdminActiveSessions } from './api'

export function AdminActiveSessions() {
  const [data, setData] = useState<AdminActiveSessionsResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function loadSessions()
    {
      try
      {
        setIsLoading(true)
        setError(null)
        const res = await getAdminActiveSessions()
        if (!cancelled)
          setData(res)

      }
      catch (err)
      {
        if (!cancelled)
          setError( err instanceof Error ? err.message : 'Unable to load active sessions.',)
      }
      finally
      {
        if (!cancelled)
          setIsLoading(false)
      }
    }

    loadSessions()

    return () => { cancelled = true }
  }, [])

  const liveAttempts = data?.liveAttempts ?? 0

  const description = isLoading
    ? 'Loading active sessions...'
    : `${liveAttempts} ${liveAttempts === 1 ? 'student is' : 'students are'} in an exam right now.`

  const kpiItems = [
    {
      label: 'Live attempts', value: isLoading ? '—' : liveAttempts
    },
    {
      label: 'Disconnected',
      value: isLoading ? '—' :  data?.disconnected ?? 0
    },
    {
      label: 'Locked', value: isLoading ? '—' : data?.locked ?? 0
    },
    {
      label: 'Heartbeat p95',
      value:
        !isLoading && data?.heartbeatP95Ms !== null && data?.heartbeatP95Ms !== undefined
          ? `${data.heartbeatP95Ms} ms`
          : '—',
    },
  ]

  const orgs = data?.byOrganization ?? []

  return (
    <div className="w-full max-w-[1440px] flex-1 px-4 py-6 font-[var(--font-sans)] lg:px-8 lg:py-7">
      <PageHeader
        eyebrow="Operations"
        title="Active sessions"
        description={description}
      />

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-center gap-3 rounded-lg border border-[var(--oxide)]/30 bg-[var(--oxide-100)]/60 px-4 py-3 text-[14px] text-[var(--graphite)]"
        >
          <Icon name="alert" className="text-[var(--oxide)]" />
          <span>{error}</span>
        </div>
      )}

      {/* 4-metric segmented KPI strip */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-[var(--line)] bg-[var(--line)] lg:grid-cols-4">
        {kpiItems.map((item) => (
          <div key={item.label} className="bg-[var(--surface)] px-5 py-4">
            <p className="flex items-center gap-1.5 text-[13px] leading-[18px] text-[var(--muted)]">
              {item.label}
            </p>
            {isLoading ? (
              <div className="mt-2 h-7 w-16 animate-pulse rounded bg-[var(--line)]" />
            ) : (
              <p className="mt-1 font-mono text-[26px] font-medium leading-8 text-[var(--graphite)] tnum">
                {item.value}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* By organization panel */}
      <Panel
        className="mt-6 overflow-hidden"
        title="By organization"
        padded={false}
      >
        {isLoading ? (
          <ul className="divide-y divide-[var(--line)]">
            {Array.from({ length: 3 }).map((_, i) => (
              <li key={i} className="flex h-14 items-center gap-4 px-5">
                <div className="h-4 flex-1 max-w-64 animate-pulse rounded bg-[var(--line)]" />
                <div className="h-4 w-16 animate-pulse rounded bg-[var(--line)]" />
              </li>
            ))}
          </ul>
        ) : orgs.length > 0 ? (
          <ul className="divide-y divide-[var(--line)]">
            {orgs.map((org) => (
              <li
                key={org.organizationId}
                className="flex h-14 items-center gap-4 px-5 text-[14px]"
              >
                <span className="flex-1 font-medium text-[var(--graphite)]">
                  {org.organizationName}
                </span>
                <span className="font-mono text-[var(--graphite)] tnum">
                  {org.liveCount} live
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            art="page"
            title="No active sessions right now"
            body="Live exam attempts across organizations will appear here automatically."
          />
        )}
      </Panel>
    </div>
  )
}
