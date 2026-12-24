import { useState } from 'react'
import { api, fmtDate, label } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { Badge, Empty, ErrorBox, Field, Spinner, useAsync } from '../../components/ui'

export default function AccountsAdmin() {
  const { user } = useAuth()
  const [status, setStatus] = useState('pending')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const data = useAsync(() => api.get(`/api/auth/admin/accounts?status=${status}`), [status])

  async function update(action) {
    setBusy(true)
    setError('')
    try {
      await action()
      data.reload()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  function review(id, approved) {
    update(() => api.post(`/api/auth/admin/accounts/${id}/review`, { approved }))
  }

  function remove(account) {
    if (window.confirm(`Permanently delete the account for ${account.email}?`)) {
      update(() => api.delete(`/api/auth/admin/accounts/${account.id}`))
    }
  }

  return <div className="space-y-6">
    <h1 className="font-display text-3xl font-extrabold sm:text-4xl">Website accounts</h1>
    <p className="text-ops-mute">Approve new accounts to enable sign-in, or view accounts by status.</p>
    <Field label="Account status">
      <select className="input max-w-xs" value={status} onChange={(e) => { setError(''); setStatus(e.target.value) }}>
        {Object.entries({ pending: 'Pending approval', active: 'Approved and active', rejected: 'Rejected', all: 'All accounts' }).map(([value, name]) =>
          <option key={value} value={value}>{name}</option>)}
      </select>
    </Field>
    <ErrorBox message={error || data.error} />
    {data.loading ? <Spinner /> : data.data?.length ? data.data.map((account) => (
      <article key={account.id} className="tile flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h2 className="break-words text-xl font-bold">{account.gamer_tag}</h2>
          <p className="break-words text-ops-mute">{account.email}</p>
          <p className="text-sm text-ops-mute">Registered {fmtDate(account.created_at)} · {label(account.role)}</p>
          <Badge>{label(account.status)}</Badge>
        </div>
        <div className="flex flex-wrap gap-3">
          {account.status === 'pending' && <>
            <button className="btn-primary" disabled={busy} onClick={() => review(account.id, true)}>Approve account</button>
            <button className="btn-ghost" disabled={busy} onClick={() => review(account.id, false)}>Reject</button>
          </>}
          {user?.role === 'super_admin' && account.status === 'active' && ['member', 'moderator'].includes(account.role) &&
            <button className="btn-ghost" disabled={busy} onClick={() => {
              const role = account.role === 'moderator' ? 'member' : 'moderator'
              if (window.confirm(`Change ${account.email} to ${role}? Moderators can manage scrims and tournaments.`)) {
                update(() => api.put(`/api/auth/admin/accounts/${account.id}/moderator`, { role }))
              }
            }}>{account.role === 'moderator' ? 'Remove moderator role' : 'Make moderator'}</button>}
          {user?.role === 'super_admin' && account.role === 'member' &&
            <button className="btn-ghost" disabled={busy} onClick={() => remove(account)}>Delete account</button>}
        </div>
      </article>
    )) : !data.error && <Empty>No accounts in this view.</Empty>}
  </div>
}
