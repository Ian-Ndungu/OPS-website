import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import MemberAccess from '../components/MemberAccess'
import { Badge, Empty, ErrorBox, Field, Spinner, useAsync } from '../components/ui'

const base = '/api/tournament-registration'
const eat = new Intl.DateTimeFormat('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short' })
const dateLabel = (value) => `${eat.format(new Date(value))} EAT`
const inputTime = (value) => value ? new Date(new Date(value).getTime() + 10800000).toISOString().slice(0, 16) : ''
const statuses = { pending: 'Awaiting review', approved: 'Approved', declined: 'Not approved' }

function Title({ children }) {
  return <h1 className="font-display text-3xl font-extrabold text-white sm:text-5xl">{children}</h1>
}

export function TournamentList() {
  const list = useAsync(() => api.get(`${base}/events`))
  return <section className="space-y-6"><Title>Tournaments</Title>
    <p className="text-ops-mute">Enter an OPS KE tournament and follow your registration from your private status link.</p>
    <ErrorBox message={list.error} />
    {list.loading ? <Spinner /> : list.data?.length ? <ul className="grid gap-4 sm:grid-cols-2">
      {list.data.map(event => <li key={event.id} className="card space-y-3">
        {event.poster_url && <Link className="block" to={`/tournaments/${event.id}`}>
          <img src={event.poster_url} alt={`${event.title} tournament poster`} loading="lazy" className="max-h-64 w-full rounded-2xl object-contain" />
        </Link>}
        <Badge>{event.registration_open ? 'Registration open' : 'Registration closed'}</Badge>
        <h2 className="font-display text-2xl font-bold">{event.title}</h2>
        <p className="text-sm text-ops-mute">{dateLabel(event.starts_at)}</p>
        <Link to={`/tournaments/${event.id}`} className="link">View tournament</Link>
      </li>)}
    </ul> : !list.error && <Empty>No tournaments announced yet.</Empty>}
  </section>
}

export function TournamentEntry() {
  const { id } = useParams()
  return <EntryForm key={id} id={id} />
}

function EntryForm({ id }) {
  const { user, ready } = useAuth()
  const info = useAsync(() => api.get(`${base}/events/${id}`), [id, user?.id])
  const [form, setForm] = useState({ ign: '', uid: '', discord: '' })
  const [receipt, setReceipt] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try { setReceipt(await api.post(`${base}/events/${id}/entries`, form)) }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  if (!ready || info.loading) return <Spinner />
  if (info.error) return <ErrorBox message={info.error} />
  const event = info.data
  const statusPath = receipt && `/tournaments/status#entry=${encodeURIComponent(receipt.status_token)}`
  const privateUrl = statusPath && window.location.origin + statusPath
  return <section className="mx-auto max-w-2xl space-y-6">
    <Link className="link" to="/tournaments">All tournaments</Link>
    <Title>{event.title}</Title>
    <p className="text-ops-mute">Starts {dateLabel(event.starts_at)} · Registration closes {dateLabel(event.deadline)}</p>
    {event.poster_url && <a href={event.poster_url} target="_blank" rel="noreferrer" className="block">
      <img src={event.poster_url} alt={`${event.title} tournament poster`} className="max-h-[75vh] w-full rounded-2xl object-contain" />
    </a>}
    {user && <p className="whitespace-pre-wrap">{event.details}</p>}
    {receipt ? <div className="card space-y-4"><h2 className="font-display text-2xl font-bold">Registration received</h2>
      <p>Save your private status link. This is where your decision and tournament links will appear. Keep it to yourself.</p>
      <Field label="Private status link"><input className="input" readOnly value={privateUrl} onFocus={e => e.target.select()} /></Field>
      <div className="flex flex-wrap gap-3"><Link to="/dashboard" className="btn-primary">My dashboard</Link><Link to={statusPath} className="btn-ghost">Check my status</Link><button className="btn-ghost" onClick={async () => { try { await navigator.clipboard.writeText(privateUrl); setCopied(true) } catch { setCopied(false) } }}>{copied ? 'Copied' : 'Copy private link'}</button></div>
    </div> : !event.registration_open ? <Empty>Registration is closed.</Empty> : !user ? <MemberAccess>Sign in to see the full event details and submit your tournament registration.</MemberAccess> :
      <form onSubmit={submit} className="card space-y-4">
        <p className="text-sm text-ops-mute">Use the same UID and Discord username you provided on the WhatsApp activity list. Organizers check that list before approving an entry.</p>
        <ErrorBox message={error} />
        <Field label="In-game name (IGN)"><input className="input" required minLength={2} maxLength={64} value={form.ign} onChange={e => setForm({ ...form, ign: e.target.value })} /></Field>
        <Field label="CODM UID"><input className="input" required inputMode="numeric" pattern="[0-9]{5,24}" maxLength={24} value={form.uid} onChange={e => setForm({ ...form, uid: e.target.value })} /></Field>
        <Field label="Discord username"><input className="input" required minLength={2} maxLength={64} placeholder="Your username, not your display name" value={form.discord} onChange={e => setForm({ ...form, discord: e.target.value })} /></Field>
        <button className="btn-primary" disabled={busy}>Register for tournament</button>
      </form>}
  </section>
}

export function TournamentStatus() {
  const { user, ready } = useAuth()
  const token = new URLSearchParams(useLocation().hash.slice(1)).get('entry')
  const data = useAsync(() => token && user ? api.post(`${base}/status`, { token }) : null, [token, user?.id])
  if (!ready) return <Spinner />
  if (!user && token) return <MemberAccess>Sign in to check your tournament registration status and view any links released to you.</MemberAccess>
  const row = data.data
  return <section className="card mx-auto max-w-2xl space-y-5">
    <Title>Registration status</Title>
    {!token && <p>Open the private link you saved when you registered.</p>}
    {data.loading && <Spinner />}
    <ErrorBox message={data.error} />
    {row && <>
      <div className="flex flex-wrap items-center gap-3"><h2 className="font-display text-2xl font-bold">{row.event.title}</h2><Badge>{statuses[row.status]}</Badge></div>
      <p>Registered as <strong>{row.ign}</strong>.</p>
      {row.status === 'pending' && <p>Organizers are checking entries against the WhatsApp activity list.</p>}
      {row.status === 'declined' && <p>Your entry was not approved. Contact a clan head if you think your details were missed.</p>}
      {row.status === 'approved' && !row.links && <p>Your entry is approved. Check this page again once organizers release the private links.</p>}
      {row.links && <div className="flex flex-wrap gap-3">
        {row.links.discord && <a className="btn-primary" href={row.links.discord} target="_blank" rel="noopener noreferrer">Open tournament Discord</a>}
        {row.links.whatsapp && <a className="btn-ghost" href={row.links.whatsapp} target="_blank" rel="noopener noreferrer">Open tournament WhatsApp</a>}
      </div>}
      <button className="btn-ghost" onClick={data.reload}>Refresh status</button>
    </>}
  </section>
}

const blank = { title: '', details: '', poster_path: null, starts_at: '', deadline: '', discord_url: '', whatsapp_url: '' }
function EventForm({ initial, onSave, onCancel, saving }) {
  const [form, setForm] = useState(initial)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const field = (key) => ({ value: form[key], onChange: e => setForm(current => ({ ...current, [key]: e.target.value })) })

  async function uploadPoster(event) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setUploading(true)
    setUploadError('')
    try {
      const body = new FormData()
      body.append('file', file)
      const { path } = await api.form(`${base}/admin/posters`, body)
      setForm(current => ({ ...current, poster_path: path }))
    } catch (err) {
      setUploadError(err.message)
    } finally {
      setUploading(false)
    }
  }
  return <form className="card space-y-4" onSubmit={e => {
    e.preventDefault()
    if (saving || uploading) return
    onSave({ ...form, starts_at: `${form.starts_at}:00+03:00`, deadline: `${form.deadline}:00+03:00`, discord_url: form.discord_url || null, whatsapp_url: form.whatsapp_url || null })
  }}>
    <Field label="Tournament name"><input className="input" required minLength={3} maxLength={120} {...field('title')} /></Field>
    <Field label="Tournament poster (optional)">
      <input className="input" type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading || saving} onChange={uploadPoster} />
    </Field>
    <p className="text-sm text-ops-mute">PNG, JPG or WebP up to 5 MB. The poster appears on the public tournament pages.</p>
    <ErrorBox message={uploadError} />
    {uploading && <p role="status" className="text-sm">Uploading poster…</p>}
    {form.poster_path && <div className="space-y-2">
      <img src={`/uploads/${form.poster_path}`} alt="Tournament poster preview" className="max-h-64 w-full rounded-2xl object-contain" />
      <button type="button" className="btn-ghost" disabled={uploading || saving} onClick={() => setForm(current => ({ ...current, poster_path: null }))}>Remove poster</button>
    </div>}
    <Field label="Public details"><textarea className="input" maxLength={3000} {...field('details')} /></Field>
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Tournament start (EAT)"><input className="input" type="datetime-local" required {...field('starts_at')} /></Field>
      <Field label="Registration deadline (EAT)"><input className="input" type="datetime-local" required {...field('deadline')} /></Field>
      <Field label="Private Discord link"><input className="input" type="url" maxLength={255} {...field('discord_url')} /></Field>
      <Field label="Private WhatsApp group invite"><input className="input" type="url" maxLength={255} {...field('whatsapp_url')} /></Field>
    </div>
    <p className="text-sm text-ops-mute">The details are public. Private links only appear on approved players’ status pages after release. Changing either link hides both until you release them again.</p>
    <div className="flex flex-wrap gap-3">
      <button className="btn-primary" disabled={saving || uploading}>{initial === blank ? 'Create tournament' : 'Save changes'}</button>
      {onCancel && <button type="button" className="btn-ghost" disabled={saving} onClick={onCancel}>Cancel</button>}
    </div>
  </form>
}

function MatchList({ entries, onSelect }) {
  const [source, setSource] = useState('')
  const [summary, setSummary] = useState('')
  function match() {
    const pairs = new Set()
    let invalid = 0
    for (const line of source.split(/\r?\n/).filter(l => l.trim())) {
      const [uid, discord, ...rest] = line.split(/[,	]/).map(s => s.trim())
      if (!/^\d{5,24}$/.test(uid) || !discord || rest.length) { invalid++; continue }
      pairs.add(`${uid}:${discord.replace(/^@/, '').toLowerCase()}`)
    }
    const matches = entries.filter(e => e.status === 'pending' && pairs.has(`${e.uid}:${e.discord}`))
    onSelect(matches.map(e => e.id))
    setSummary(`${matches.length} pending entries matched. ${invalid ? `${invalid} lines skipped because the format didn’t match. ` : ''}Check the selected entries before approving.`)
  }
  return <details className="card space-y-3">
    <summary className="cursor-pointer font-semibold">Match against the WhatsApp activity list</summary>
    <p className="text-sm text-ops-mute">Paste one UID and Discord username per line, separated by a tab or comma. This list stays in your browser. Matching selects entries for review; it does not approve them.</p>
    <Field label="Activity list (UID, Discord username)"><textarea className="input min-h-24" value={source} onChange={e => setSource(e.target.value)} /></Field>
    <button className="btn-ghost" disabled={!source.trim()} onClick={match}>Select matching entries</button>
    {summary && <p role="status">{summary}</p>}
  </details>
}

export function TournamentOrganizer() {
  const { hasRole } = useAuth()
  return hasRole('clan_verifier', 'results_admin', 'moderator') ? <OrganizerPanel /> : <ErrorBox message="Only tournament organizers can manage entries." />
}

function OrganizerPanel() {
  const list = useAsync(() => api.get(`${base}/events`))
  const [selected, setSelected] = useState('')
  const [editing, setEditing] = useState(false)
  const queue = useAsync(() => selected ? api.get(`${base}/admin/events/${selected}`) : null, [selected])
  const [ids, setIds] = useState([])
  const [filter, setFilter] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const row = queue.data?.id === Number(selected) ? queue.data : null
  const entries = row?.entries || []
  const visible = entries.filter(e => `${e.ign} ${e.uid} ${e.discord} ${e.status}`.toLowerCase().includes(filter.trim().toLowerCase()))
  async function perform(fn, notice) {
    if (saving) return
    setSaving(true); setError(''); setMessage('')
    try { const result = await fn(); setMessage(notice); return result }
    catch (err) { setError(err.message) }
    finally { setSaving(false) }
  }
  async function save(body) {
    await perform(async () => {
      if (selected) { await api.put(`${base}/admin/events/${selected}`, body); setEditing(false); queue.reload() }
      else { const added = await api.post(`${base}/admin/events`, body); setSelected(String(added.id)) }
      list.reload()
    }, selected ? 'Tournament updated.' : 'Tournament created. Share its public registration page.')
  }
  async function review(status) {
    await perform(async () => {
      await api.post(`${base}/admin/events/${selected}/review`, { ids, status })
      setIds([]); queue.reload()
    }, 'Selected entries updated.')
  }
  async function release(publish) {
    if (publish && !window.confirm('Make the private links visible now to all approved participants?')) return
    await perform(async () => {
      await api.post(`${base}/admin/events/${selected}/release`, { publish }); queue.reload()
    }, publish ? 'Links released to approved participants.' : 'Links removed from private status pages.')
  }
  return <section className="space-y-6"><Title>Tournament registration</Title>
    <Field label="Manage tournament"><select className="input max-w-md" value={selected} disabled={saving} onChange={e => { setSelected(e.target.value); setEditing(false); setIds([]); setFilter(''); setError(''); setMessage('') }}>
      <option value="">Create a tournament</option>{list.data?.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}
    </select></Field>
    <ErrorBox message={error || list.error || queue.error} />
    {message && <p role="status">{message}</p>}
    {!selected && <EventForm key="new" initial={blank} saving={saving} onSave={save} />}
    {selected && queue.loading && !row && <Spinner />}
    {row && <>
      <div className="card space-y-4">
        <div><h2 className="font-display text-2xl font-bold text-white">{row.title}</h2>
          <p className="mt-2 text-sm text-ops-mute">Starts {dateLabel(row.starts_at)} · Registration closes {dateLabel(row.deadline)}</p></div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn-primary" aria-expanded={editing} aria-controls="tournament-editor" disabled={editing || saving} onClick={() => { setError(''); setMessage(''); setEditing(true) }}>Edit tournament</button>
          <Link className="btn-ghost" to={`/tournaments/${row.id}`}>Open public registration page</Link>
        </div>
      </div>
      {editing && <div id="tournament-editor" className="space-y-3">
        <h3 className="font-display text-xl font-bold">Edit tournament details</h3>
        <EventForm key={row.id} initial={{ title: row.title, details: row.details, poster_path: row.poster_path, starts_at: inputTime(row.starts_at), deadline: inputTime(row.deadline), discord_url: row.discord_url || '', whatsapp_url: row.whatsapp_url || '' }} saving={saving} onSave={save} onCancel={() => { setEditing(false); setError('') }} />
      </div>}
      <section className="card space-y-3"><h2 className="font-display text-xl font-bold">Release links</h2>
        <p className="text-sm text-ops-mute">Approved players see both links on their private status pages after release. Players approved later will also see them. This does not send WhatsApp or Discord messages.</p>
        <button disabled={saving} className={row.released ? 'btn-ghost' : 'btn-primary'} onClick={() => release(!row.released)}>{row.released ? 'Hide released links' : 'Release links to approved players'}</button>
      </section>
      <h2 className="font-display text-2xl font-bold">Review entries</h2>
      <p className="text-ops-mute">{entries.length} registered · {entries.filter(e => e.status === 'approved').length} approved</p>
      <MatchList key={row.id} entries={entries} onSelect={setIds} />
      <Field label="Search entries"><input className="input" value={filter} onChange={e => setFilter(e.target.value)} placeholder="IGN, UID, Discord or status" /></Field>
      <div className="flex flex-wrap items-center gap-2"><span>{ids.length} selected</span>
        <button className="btn-primary" disabled={saving || !ids.length} onClick={() => review('approved')}>Approve selected</button>
        <button className="btn-ghost" disabled={saving || !ids.length} onClick={() => review('declined')}>Decline selected</button>
        <button className="btn-ghost" disabled={saving || !ids.length} onClick={() => review('pending')}>Return to review</button>
      </div>
      {visible.length ? <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm">
        <thead><tr>{['Select', 'IGN', 'UID', 'Discord', 'Status'].map(h => <th className="p-2" key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{visible.map(p => <tr key={p.id} className="border-t border-ops-line">
          <td className="p-2"><input type="checkbox" aria-label={`Select ${p.ign} (${p.uid})`} checked={ids.includes(p.id)} onChange={e => setIds(e.target.checked ? [...ids, p.id] : ids.filter(i => i !== p.id))} /></td>
          <td className="p-2">{p.ign}</td><td className="p-2">{p.uid}</td><td className="p-2">{p.discord}</td><td className="p-2"><Badge>{statuses[p.status]}</Badge></td>
        </tr>)}</tbody>
      </table></div> : <Empty>No matching registrations.</Empty>}
    </>}
  </section>
}
