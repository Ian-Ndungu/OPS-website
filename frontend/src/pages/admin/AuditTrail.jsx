import { useState } from 'react'
import { api, label } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { Empty, ErrorBox, Field, Spinner, useAsync } from '../../components/ui'

const pageSize = 30
const date = new Intl.DateTimeFormat('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short' })

export default function AuditTrail() {
  const { hasRole } = useAuth()
  return hasRole('super_admin') ? <Activity /> : <ErrorBox message="The platform audit trail is available to super admins." />
}

function Activity() {
  const [filters, setFilters] = useState({ q: '', actor_id: '', start: '', end: '' })
  const [applied, setApplied] = useState({})
  const [offset, setOffset] = useState(0)
  const query = new URLSearchParams({ ...applied, offset, limit: pageSize })
  const data = useAsync(() => api.get(`/api/admin/activity?${query}`), [JSON.stringify(applied), offset])
  const set = key => event => setFilters(current => ({ ...current, [key]: event.target.value }))
  return <section className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="font-display text-3xl font-extrabold">Audit trail</h1>
        <p className="mt-2 text-sm text-ops-mute">Recorded actions across the platform. Times are shown in Nairobi time (EAT).</p></div>
      <button className="btn-ghost" disabled={data.loading} onClick={data.reload}>Refresh</button>
    </div>
    <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
      event.preventDefault()
      setOffset(0)
      setApplied(Object.fromEntries(Object.entries(filters).filter(([, v]) => v).map(([key, value]) =>
        [key, ['start', 'end'].includes(key) ? `${value}:00+03:00` : value])))
    }}>
      <Field label="Action"><input className="input" placeholder="e.g. tournament, login, mythic" value={filters.q} onChange={set('q')} maxLength={100} /></Field>
      <Field label="Actor account ID"><input className="input" type="number" min={1} value={filters.actor_id} onChange={set('actor_id')} /></Field>
      <Field label="From (EAT)"><input className="input" type="datetime-local" value={filters.start} onChange={set('start')} /></Field>
      <Field label="Until (EAT)"><input className="input" type="datetime-local" value={filters.end} onChange={set('end')} /></Field>
      <button className="btn-primary">Apply filters</button>
      <button type="button" className="btn-ghost" onClick={() => { setFilters({ q: '', actor_id: '', start: '', end: '' }); setApplied({}); setOffset(0) }}>Clear</button>
    </form>
    <ErrorBox message={data.error} />
    {data.loading ? <Spinner /> : data.data?.items.length ? <ol className="space-y-3">
      {data.data.items.map(row => <li key={row.id} className="tile space-y-3">
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="font-semibold">{label(row.action.replaceAll('.', ' '))}</h2>
          <time className="text-xs text-ops-mute" dateTime={row.created_at}>{date.format(new Date(row.created_at))} EAT</time>
        </div>
        <p className="text-sm">{row.actor}{row.actor_id != null && ` · Account #${row.actor_id}`} · {label(row.entity_type)} {row.entity_id && `#${row.entity_id}`}</p>
        {(row.before || row.after) && <details className="text-sm">
          <summary className="cursor-pointer text-ops-link">View recorded changes</summary>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            {[['Before', row.before], ['After', row.after]].map(([title, value]) => <div key={title} className="min-w-0 flex-1">
              <h3 className="mb-1 font-semibold">{title}</h3>
              <pre className="overflow-auto whitespace-pre-wrap break-words rounded-xl bg-ops-bg p-3 text-xs">{JSON.stringify(value, null, 2)}</pre>
            </div>)}
          </div>
        </details>}
      </li>)}
    </ol> : !data.error && <Empty>No recorded actions match these filters.</Empty>}
    {data.data && <div className="flex flex-wrap items-center gap-3 text-sm">
      <button className="btn-ghost" disabled={data.loading || offset === 0} onClick={() => setOffset(offset - pageSize)}>Previous</button>
      <span>{data.data.total} actions · Page {Math.floor(offset / pageSize) + 1}</span>
      <button className="btn-ghost" disabled={data.loading || offset + pageSize >= data.data.total} onClick={() => setOffset(offset + pageSize)}>Next</button>
    </div>}
  </section>
}
