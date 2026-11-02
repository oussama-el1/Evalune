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
    value: '1,248',
    description: 'Mock data for now',
  },
  {
    label: 'Suspended users',
    value: '12',
    description: 'Requires the admin API later',
  },
  {
    label: 'Open integrity cases',
    value: '7',
    description: 'Requires the integrity API later',
  },
]

export function AdminDashboard() {
  return (
    <main className="min-h-screen bg-slate-50 p-8">
      <h1 className="text-3xl font-bold text-slate-900">Admin dashboard</h1>
      <p className="mt-2 text-slate-600">Platform overview</p>

      <section className="mt-8 grid gap-4 md:grid-cols-3">
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </section>
    </main>
  )
}
