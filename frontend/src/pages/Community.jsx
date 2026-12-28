import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Counter } from '../components/Motion'
import { api, label } from '../lib/api'
import { useAuth } from '../lib/auth'
import { MemberLoginLink } from '../components/MemberAccess'
import { Badge, Empty, ErrorBox, Field, Modal, Spinner, useAsync } from '../components/ui'

const eat = new Intl.DateTimeFormat('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short' })
const localEat = (value) => new Date(new Date(value).getTime() + 10800000).toISOString().slice(0, 16)
function Heading({ children }) {
  return <h1 className="font-display text-4xl font-extrabold text-white sm:text-5xl">{children}</h1>
}

export function ScrimSignup({ id }) {
  const { user } = useAuth()
  const config = useAsync(() => api.get(`/api/community/scrims/${id}`), [id, user?.id])
  const entries = useAsync(() => user ? api.get('/api/community/scrims/my-entries') : null, [user?.id])
  const [form, setForm] = useState({ entry_type: 'individual', squad: '', gamer_tags: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try { await api.post(`/api/community/scrims/${id}/entries`, form); setSent(true); config.reload() }
    catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  if (config.loading) return <Spinner />
  if (config.error) return <ErrorBox message={config.error} />
  const c = config.data
  if (!c) return null
  return <section className="card mt-6 space-y-4" aria-label="Scrim sign-ups">
    <h2 className="font-display text-2xl font-bold">Scrim sign-ups</h2>
    <p className="text-ops-mute">{user && c.available != null && `${c.available} of ${c.capacity} entry slots available · `}Deadline {eat.format(new Date(c.deadline))} EAT</p>
    <ErrorBox message={error} />
    {sent ? <p role="status">Entry submitted. An admin will review it before confirming your slot.</p> : !c.open ? <p>Sign-ups are closed.</p> : !user ? <MemberLoginLink>Sign in to register</MemberLoginLink> : c.available === 0 ? <p>All entry slots are confirmed.</p> : entries.loading ? <Spinner /> : entries.error ? <ErrorBox message={entries.error} /> :
      <form onSubmit={submit} className="space-y-3">
        <Field label="Registration type"><select className="input" value={form.entry_type} onChange={e => setForm({ ...form, entry_type: e.target.value })}><option value="individual">Individual</option><option value="squad">Squad</option></select></Field>
        <p className="text-sm text-ops-mute">One entry per account. Each confirmed individual or squad uses one slot.</p>
        {form.entry_type === 'individual' ? <p className="text-sm">Signing up as <strong>{user.gamer_tag}</strong>.</p> : <>
        <Field label="Squad name"><input className="input" required minLength={2} maxLength={80} value={form.squad} onChange={e => setForm({ ...form, squad: e.target.value })} /></Field>
        <Field label="Squad gamer tags (one per line)"><textarea className="input" required minLength={2} maxLength={800} value={form.gamer_tags} onChange={e => setForm({ ...form, gamer_tags: e.target.value })} /></Field>
        </>}
        <button disabled={busy} className="btn-primary">{form.entry_type === 'individual' ? 'Register as individual' : 'Register squad'}</button>
      </form>}
    {user && <Link className="link" to="/my-scrims">View my entries</Link>}
  </section>
}

export function MyScrims() {
  const info = useAsync(() => api.get('/api/community/scrims/my-entries'))
  return <section className="space-y-6"><Heading>My scrims</Heading><ErrorBox message={info.error} />
    {info.loading ? <Spinner /> : info.data?.length ? <ul className="grid gap-3 sm:grid-cols-2">{info.data.map(e => <li key={e.slug} className="card flex flex-wrap justify-between gap-3"><div><Link className="link" to={`/announcements/${e.slug}`}>{e.title}</Link><p>{e.squad} · {label(e.entry_type)}</p></div><Badge>{e.status}</Badge></li>)}</ul> : !info.error && <Empty>No scrim entries yet.</Empty>}
  </section>
}

export function ClanRoster() {
  const { hasRole } = useAuth()
  return hasRole('clan_verifier') ? <LeaderRoster /> : <ErrorBox message="Only clan verifiers and super admins can view the clan roster." />
}

function EditRosterMember({ member, onClose, onSaved }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fields = [['gamer_tag', 'Gamer tag', 64, true]]
  if (member.application_id) fields.push(
    ['player_id', 'CODM UID', 80, true],
    ['game', 'Game', 80, true],
    ['clan_tag', 'Clan tag', 32, true],
    ['whatsapp_number', 'WhatsApp number', 24, false],
    ['discord_name', 'Discord username', 33, false],
  )
  if (member.account_id) fields.push(['division', 'Division', 64, false])

  async function save(event) {
    event.preventDefault()
    if (busy) return
    const values = Object.fromEntries(Array.from(new FormData(event.currentTarget), ([key, value]) => [key, value.trim() || null]))
    if (values.whatsapp_number) values.whatsapp_number = values.whatsapp_number.replace(/[ ()-]/g, '')
    if (values.discord_name) values.discord_name = values.discord_name.toLowerCase().replace(/^@/, '')
    const path = member.application_id ? `applications/${member.application_id}` : `accounts/${member.account_id}`
    setBusy(true)
    setError('')
    try {
      await api.put(`/api/community/admin/roster/${path}`, values)
      onSaved()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return <Modal title="Edit member information" onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={save} className="space-y-4" aria-busy={busy}>
      <ErrorBox message={error} />
      {fields.map(([key, title, max, required]) => <Field key={key} label={title}>
        <input className="input" name={key} defaultValue={member[key] ?? ''} maxLength={max} required={required}
          inputMode={key === 'whatsapp_number' ? 'tel' : undefined} disabled={busy} />
      </Field>)}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        <button className="btn-ghost" type="button" disabled={busy} onClick={onClose}>Cancel</button>
      </div>
    </form>
  </Modal>
}

function LeaderRoster() {
  const roster = useAsync(() => api.get('/api/community/admin/roster'))
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState(null)
  const [notice, setNotice] = useState('')
  const [status, setStatus] = useState('')
  const members = roster.data || []
  const displayed = members.filter(p => (!status || p.account_status === status)
    && [p.gamer_tag, p.player_id, p.game, p.division, p.clan_tag].some(value => value?.toLowerCase().includes(search.trim().toLowerCase())))
  const accountLabel = (value) => ({ active: 'Active', pending: 'Pending approval', rejected: 'Account rejected', not_registered: 'No account yet' }[value] || label(value))
  return <section className="space-y-6">
    <Heading>Clan roster</Heading>
    <p className="text-ops-mute">See approved clan members and existing verified members. Website account status is separate from clan membership.</p>
    {roster.data && <dl className="grid gap-3 sm:grid-cols-3">
      {[['Clan members', members.length], ['Active accounts', members.filter(p => p.account_status === 'active').length], ['No website account', members.filter(p => p.account_status === 'not_registered').length]].map(([title, count]) => <div key={title} className="tile"><dt className="text-sm text-ops-mute">{title}</dt><dd className="mt-1 font-display text-2xl font-bold"><Counter value={count} /></dd></div>)}
    </dl>}
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Find a member"><input className="input" placeholder="Gamer tag, CODM UID, game or division" value={search} onChange={e => setSearch(e.target.value)} /></Field>
      <Field label="Website account status"><select className="input" value={status} onChange={e => setStatus(e.target.value)}><option value="">All accounts</option>{['active', 'pending', 'not_registered', 'rejected'].map(s => <option key={s} value={s}>{accountLabel(s)}</option>)}</select></Field>
    </div>
    <ErrorBox message={roster.error} />
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {editing && <EditRosterMember member={editing} onClose={() => setEditing(null)} onSaved={() => {
      setEditing(null)
      setNotice('Member information saved.')
      roster.reload()
    }} />}
    {roster.loading ? <Spinner /> : displayed.length ? <ul className="grid gap-4 xl:grid-cols-2">{displayed.map(p => <li className="player-card card space-y-3" key={p.application_id ? `app-${p.application_id}` : `account-${p.account_id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-display text-xl font-bold">{p.gamer_tag}</h2><Badge>{accountLabel(p.account_status)}</Badge></div>
      <dl className="grid grid-cols-2 gap-3 text-sm">{[['CODM UID', p.player_id], ['Game', p.game], ['Division', p.division], ['Clan tag', p.clan_tag], ['Website role', p.role && label(p.role)], ['Clan approved', p.approved_at && eat.format(new Date(p.approved_at)) + ' EAT']].map(([title, value]) => <div key={title}><dt className="text-ops-mute">{title}</dt><dd className="break-words">{value || '—'}</dd></div>)}</dl>
      <button type="button" className="btn-ghost" onClick={() => { setNotice(''); setEditing(p) }}>Edit member</button>
    </li>)}</ul> : !roster.error && <Empty>{members.length ? 'No clan members match these filters.' : 'No approved or verified clan members yet.'}</Empty>}
    <Link className="link" to="/admin/clan-requests">Review clan applications</Link>
  </section>
}

export function SeasonStandings() {
  const current = Number(new Intl.DateTimeFormat('en', {timeZone: 'Africa/Nairobi', year: 'numeric'}).format(new Date()))
  const [year, setYear] = useState(current)
  const info = useAsync(() => api.get(`/api/community/season?year=${year}`), [year])
  return <section className="space-y-6"><Heading>Season standings</Heading><p className="text-ops-mute">Totals from published, completed tournaments, grouped by game and competition format.</p>
    <Field label="Season year"><input className="input max-w-40" type="number" min={2000} max={2100} value={year} onChange={e => {const y = Number(e.target.value); if (y >= 2000 && y <= 2100) setYear(y)}} /></Field>
    <ErrorBox message={info.error} />
    {info.loading && <Spinner />}
    {info.data?.mvp && <article className="card"><p className="text-ops-link">Latest tournament MVP</p><h2 className="font-display text-3xl font-bold">{info.data.mvp.name}</h2><Link className="link" to={`/results/${info.data.mvp.id}`}>{info.data.mvp.tournament}</Link></article>}
    {info.data && !info.data.groups.length && <Empty>No completed tournament results for this season.</Empty>}
    {info.data?.groups.map(g => <article className="card space-y-3" key={`${g.game}-${g.mode}`}><h2 className="font-display text-xl font-bold">{g.game} · {label(g.mode)}</h2><div className="overflow-x-auto"><table className="w-full min-w-[340px] text-left text-sm"><thead><tr>{['Rank', 'Squad', 'Points', 'Wins', 'Matches'].map(x => <th scope="col" className="p-2" key={x}>{x}</th>)}</tr></thead><tbody>{g.teams.map((t, i) => <tr key={t.team_id} className="border-t border-ops-line">{[i+1,t.team,t.points,t.wins,t.matches].map((v,j) => <td key={j} className="p-2">{v}</td>)}</tr>)}</tbody></table></div></article>)}
  </section>
}

export function ApplicationStatus() {
  const { user, ready } = useAuth()
  const { hash } = useLocation()
  const token = new URLSearchParams(hash.slice(1)).get('status') || ''
  const info = useAsync(() => token ? api.post('/api/clan/application-status', { token }) : null, [token])
  const copy = { pending: 'An admin is reviewing your application.', approved: 'You have been approved. Your clan reviewer will share your private account invitation separately.', needs_information: 'Your reviewer needs more details. Contact the clan team using your existing conversation, or submit a new application with the requested details if you haven’t been contacted.', rejected: 'Your application was reviewed and was not approved.' }
  return <section className="card mx-auto max-w-xl space-y-5"><Heading>Clan application status</Heading>
    {!token ? <p>Open the private status link you received when submitting your application.</p> : info.loading ? <Spinner /> : info.error ? <ErrorBox message={info.error} /> : info.data && <><Badge>{info.data.status}</Badge><p>{copy[info.data.status]}</p>{info.data.public_note && <p className="tile whitespace-pre-wrap">{info.data.public_note}</p>}</>}
    {ready && <Link className="link" to={user ? '/announcements' : '/join-clan'}>{user ? 'Clan announcements' : 'Back to Join clan'}</Link>}
  </section>
}

export function FeaturedHighlight() {
  const clip = useAsync(() => api.get('/api/community/clip'))
  if (!clip.data) return null
  return <section className="card grid gap-6 sm:grid-cols-[1fr_minmax(180px,300px)] sm:items-center"><div className="space-y-4"><p className="font-mono text-xs uppercase tracking-widest text-ops-link">OPS KE / Highlights</p><h2 className="font-display text-3xl font-extrabold">Clip of the week</h2><p className="text-ops-mute">{clip.data.caption}</p><a className="btn-ghost" href={clip.data.url} target="_blank" rel="noopener noreferrer">Watch on TikTok ↗</a></div>
    <iframe className="aspect-[9/14] w-full rounded-xl border-0 bg-ops-raised" src={`https://www.tiktok.com/player/v1/${clip.data.video_id}`} title="OPS KE featured TikTok clip" loading="lazy" allow="encrypted-media; fullscreen" allowFullScreen />
  </section>
}

function ScrimAdmin({ item }) {
  const base = `/api/community/admin/scrims/${item.id}`
  const data = useAsync(() => api.get(`${base}/entries`), [item.id])
  const [deadline, setDeadline] = useState('')
  const [capacity, setCapacity] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const config = useAsync(async () => {
    const row = await api.get(`/api/community/scrims/${item.id}`).catch(e => { if(e.status === 404) return null; throw e })
    setDeadline(row ? localEat(row.deadline) : '')
    setCapacity(row?.capacity ?? '')
    return row
  }, [item.id])
  async function save(event) {
    event.preventDefault(); setError(''); setSaved(false)
    try { await api.put(base, { deadline: `${deadline}:00+03:00`, capacity: Number(capacity) }); setSaved(true) } catch(e) { setError(e.message) }
  }
  async function review(id, status) {
    setError('')
    try { await api.patch(`${base}/entries/${id}`, { status }); data.reload() } catch(e) { setError(e.message) }
  }
  return <div className="space-y-4">
    <ErrorBox message={error || data.error || config.error} />
    <form onSubmit={save} className="card grid gap-3 sm:grid-cols-2">
      <Field label="Entry deadline (EAT)"><input required className="input" type="datetime-local" value={deadline} onChange={e => setDeadline(e.target.value)} /></Field>
      <Field label="Entry capacity (one slot per individual or squad)"><input required className="input" type="number" min={1} max={100} value={capacity} onChange={e => setCapacity(e.target.value)} /></Field>
      <button disabled={config.loading} className="btn-primary">Save signup settings</button>{saved && <p role="status">Saved.</p>}
    </form>
    {data.loading ? <Spinner /> : data.data?.length ? data.data.map(row => <article className="tile space-y-2" key={row.id}><p className="font-semibold">{row.squad} · {label(row.entry_type)}{row.entry_type === 'squad' && ` · Captain: ${row.captain}`}</p>{row.entry_type === 'squad' && <p className="whitespace-pre-wrap text-sm text-ops-mute">{row.gamer_tags}</p>}<Badge>{row.status}</Badge><div className="flex flex-wrap gap-2"><button className="btn-primary" onClick={() => review(row.id,'confirmed')}>Confirm entry</button><button className="btn-ghost" onClick={() => review(row.id,'declined')}>Decline entry</button></div></article>) : !data.error && <Empty>No scrim entries yet.</Empty>}
  </div>
}

export function CommunityAdmin() {
  const { hasRole } = useAuth()
  const scrims = useAsync(() => api.get('/api/announcements?category=Scrims&limit=50'))
  const clip = useAsync(() => api.get('/api/community/clip'))
  const [id, setId] = useState('')
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const scheduledScrims = scrims.data?.filter(a => a.scrim) || []
  const item = scheduledScrims.find(a => String(a.id) === id)
  const featured = draft || clip.data || { url: '', caption: '' }
  const save = async (e) => {
    e.preventDefault(); setError(''); setSaved(false)
    try { await api.put('/api/community/admin/clip', { ...featured, url: featured.url.trim().split(/[?#]/)[0] }); setSaved(true); clip.reload() } catch(x) { setError(x.message) }
  }
  return <div className="space-y-8"><Heading>Community</Heading>
    <section className="space-y-4"><h2 className="font-display text-2xl font-bold">Scrim sign-ups</h2>
      <p className="text-ops-mute">Set the start time and open sign-ups in Announcements, then configure the deadline and slots here.</p>
      <ErrorBox message={scrims.error} /><Field label="Published scrim"><select className="input" value={id} onChange={e => setId(e.target.value)}><option value="">Choose a scrim</option>{scheduledScrims.map(a => <option key={a.id} value={a.id}>{a.title}</option>)}</select></Field>
      {scrims.loading ? <Spinner /> : !scrims.error && !scheduledScrims.length && <Empty>No scheduled scrims yet. Set a start time on a Scrims announcement and publish it to configure sign-ups here.</Empty>}
      {item && <ScrimAdmin key={item.id} item={item} />}
    </section>
    {hasRole('content_admin') && <section className="space-y-4"><h2 className="font-display text-2xl font-bold">Featured TikTok clip</h2>
      <ErrorBox message={error || clip.error} />
      {!clip.loading && !clip.error && !clip.data && <p className="text-sm text-ops-mute">No clip featured yet. Add a full TikTok video link and caption below.</p>}
      <form className="card space-y-3" onSubmit={save}>
        <Field label="Full TikTok video URL"><input className="input" type="url" required value={featured.url} onChange={e => setDraft({ ...featured, url: e.target.value })} /></Field>
        <Field label="Highlight caption"><textarea className="input" required minLength={3} maxLength={300} value={featured.caption} onChange={e => setDraft({ ...featured, caption: e.target.value })} /></Field>
        <button className="btn-primary">Feature clip</button>{saved && <p role="status">Homepage clip updated.</p>}
      </form></section>}
  </div>
}
