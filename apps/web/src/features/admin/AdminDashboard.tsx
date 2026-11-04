type StatCardProps = {
  label: string
  value: string
  description: string
}

function StatCard({ label, value, description }: StatCardProps) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold text-slate-900">{value}</p>
      <p className="mt-2 text-sm text-slate-600">{description}</p>
    </article>
  )
}

const stats = [
  {
    label: 'Total users',
    value: '18,204',
    description: '+412 this period',
  },
  {
    label: 'Active users',
    value: '6,210',
    description: '+6.1%',
  },
  {
    label: 'Teachers / Students',
    value: '1,184 / 16,998',
    description: 'Platform accounts',
  },
  {
    label: 'Organizations',
    value: '312',
    description: '+9 this period',
  },
  {
    label: 'Published + open exams',
    value: '227',
    description: 'Available now',
  },
  {
    label: 'Attempts today',
    value: '3,941',
    description: '412 live now',
  },
  {
    label: 'Integrity alerts today',
    value: '168',
    description: '7 escalated',
  },
  {
    label: 'Completion rate',
    value: '96.4%',
    description: 'Submitted attempts',
  },
  {
    label: 'Avg. autosave latency',
    value: '182 ms',
    description: 'Server response time',
  },
  {
    label: 'Suspended accounts',
    value: '23',
    description: '+2 this period',
  },
]

export function AdminDashboard() {
  return (
    <main className="min-h-screen bg-slate-50 p-8">
      <header className="flex items-start justify-between gap-6">
  <div>
    <p className="text-sm font-medium text-emerald-700">
      Platform administration
    </p>

    <h1 className="mt-1 text-3xl font-bold text-slate-900">
      Overview
    </h1>

    <p className="mt-2 text-sm text-slate-600">
      Wednesday 1 October 2026 · 09:52 UTC
    </p>
  </div>

  <div className="flex rounded-lg border border-slate-200 bg-white p-1">
    <button className="rounded-md px-3 py-2 text-sm text-slate-600">
      7 days
    </button>

    <button className="rounded-md bg-slate-900 px-3 py-2 text-sm text-white">
      30 days
    </button>

    <button className="rounded-md px-3 py-2 text-sm text-slate-600">
      6 months
    </button>
  </div>
</header>

      <section className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </section>
    </main>
  )
}
