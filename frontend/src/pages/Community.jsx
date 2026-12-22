import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api, label } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Badge, Empty, ErrorBox, Field, Spinner, useAsync } from '../components/ui'

const eat = new Intl.DateTimeFormat('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short' })
const localEat = (value) => new Date(new Date(value).getTime() + 10800000).toISOString().slice(0, 16)
function Heading({ children }) {
  return <h1 className="font-display text-4xl font-extrabold text-white sm:text-5xl">{children}</h1>
}

export function ScrimSignup({ id }) {
  const { user } = useAuth()
  const config = useAsync(() => api.get(`/api/community/scrims/${id}`), [id])
  const entries = useAsync(() => user ? api.get('/api/community/scrims/my-entries') : null, [user?.id])
  const [form, setForm] = useState({ squad: '', gamer_tags: '' })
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
  return <section className="card mt-6 space-y-4" aria-label="Squad sign-ups">
    <h2 className="font-display text-2xl font-bold">Squad sign-ups</h2>
    <p className="text-ops-mute">{c.available} of {c.capacity} squad slots available · Deadline {eat.format(new Date(c.deadline))} EAT</p>
    <ErrorBox message={error} />
    {sent ? <p role="status">Squad submitted. An admin will confirm your slot.</p> : !c.open ? <p>Sign-ups are closed.</p> : !c.available ? <p>All squad slots are confirmed.</p> : !user ? <Link className="btn-ghost" to="/login">Member sign-in</Link> : entries.loading ? <Spinner /> : entries.error ? <ErrorBox message={entries.error} /> :
      <form onSubmit={submit} className="space-y-3">
        <Field label="Squad name"><input className="input" required minLength={2} maxLength={80} value={form.squad} onChange={e => setForm({ ...form, squad: e.target.value })} /></Field>
        <Field label="Squad gamer tags (one per line)"><textarea className="input" required minLength={2} maxLength={800} value={form.gamer_tags} onChange={e => setForm({ ...form, gamer_tags: e.target.value })} /></Field>
        <button disabled={busy} className="btn-primary">Register squad</button>
      </form>}
    {user && <Link className="link" to="/my-scrims">View my squad entries</Link>}
  </section>
}

export function MyScrims() {
  const info = useAsync(() => api.get('/api/community/scrims/my-entries'))
  return <section className="space-y-6"><Heading>My scrims</Heading><ErrorBox message={info.error} />
    {info.loading ? <Spinner /> : info.data?.length ? <ul className="grid gap-3 sm:grid-cols-2">{info.data.map(e => <li key={e.slug} className="card flex flex-wrap justify-between gap-3"><div><Link className="link" to={`/announcements/${e.slug}`}>{e.title}</Link><p>{e.squad}</p></div><Badge>{e.status}</Badge></li>)}</ul> : !info.error && <Empty>No squad entries yet.</Empty>}
  </section>
}

export function ClanRoster() {
  const { user } = useAuth()
  const roster = useAsync(() => api.get('/api/community/roster'))
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState(null)
  const edit = async () => {
    setEditing(true); setError('')
    try { setForm(await api.get('/api/community/roster/me') || { squad: '', mode: 'Both', captain: false, public: false }) }
    catch (e) { setError(e.message) }
  }
  const save = async (e) => {
    e.preventDefault(); setError('')
    try { await api.put('/api/community/roster/me', form); setEditing(false); roster.reload() }
    catch (e) { setError(e.message) }
  }
  const groups = Object.groupBy ? Object.groupBy(roster.data || [], p => p.squad) : (roster.data || []).reduce((map, p) => ((map[p.squad] ??= []).push(p), map), Object.create(null))
  return <section className="space-y-6"><Heading>Clan roster</Heading><p className="text-ops-mute">Active members who choose to share their gamer tag and squad.</p>
    {user && !editing && <button className="btn-primary" onClick={edit}>Edit my roster listing</button>}
    <ErrorBox message={error || roster.error} />
    {editing && <><button className="btn-ghost" onClick={() => { setEditing(false); setForm(null); setError('') }}>Close editor</button>{form && <form className="card space-y-4" onSubmit={save}>
      <Field label="Squad"><input className="input" required minLength={2} maxLength={80} value={form.squad} onChange={e => setForm({ ...form, squad: e.target.value })} /></Field>
      <Field label="Preferred mode"><select className="input" value={form.mode} onChange={e => setForm({ ...form, mode: e.target.value })}>{['MP', 'BR', 'Both'].map(m => <option key={m}>{m}</option>)}</select></Field>
      <label className="flex gap-2"><input type="checkbox" checked={form.captain} onChange={e => setForm({ ...form, captain: e.target.checked })} /> I captain this squad</label>
      <label className="flex gap-2"><input type="checkbox" checked={form.public} onChange={e => setForm({ ...form, public: e.target.checked })} /> Show my gamer tag in the public roster</label>
      <button className="btn-primary">Save listing</button>
    </form>}</>}
    {roster.loading ? <Spinner /> : Object.keys(groups).length ? <div className="grid gap-4 sm:grid-cols-2">{Object.entries(groups).map(([squad, players]) => <article className="card" key={squad}><h2 className="font-display text-xl font-bold">{squad}</h2><ul className="mt-3 space-y-2">{players.map((p, i) => <li key={i} className="flex flex-wrap justify-between gap-2"><span>{p.gamer_tag}{p.captain && ' · Captain'}</span><span className="text-ops-mute">{p.mode}</span></li>)}</ul></article>)}</div> : !roster.error && <Empty>No public roster listings yet.</Empty>}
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
  const { hash } = useLocation()
  const token = new URLSearchParams(hash.slice(1)).get('status') || ''
  const info = useAsync(() => token ? api.post('/api/clan/application-status', { token }) : null, [token])
  const copy = { pending: 'An admin is reviewing your application.', approved: 'You have been approved. Your clan reviewer will share your private account invitation separately.', needs_information: 'Your reviewer needs more details. Contact the clan team using your existing conversation, or submit a new application with the requested details if you haven’t been contacted.', rejected: 'Your application was reviewed and was not approved.' }
  return <section className="card mx-auto max-w-xl space-y-5"><Heading>Clan application status</Heading>
    {!token ? <p>Open the private status link you received when submitting your application.</p> : info.loading ? <Spinner /> : info.error ? <ErrorBox message={info.error} /> : info.data && <><Badge>{info.data.status}</Badge><p>{copy[info.data.status]}</p>{info.data.public_note && <p className="tile whitespace-pre-wrap">{info.data.public_note}</p>}</>}
    <Link className="link" to="/join-clan">Back to Join clan</Link>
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
      <Field label="Squad capacity"><input required className="input" type="number" min={1} max={100} value={capacity} onChange={e => setCapacity(e.target.value)} /></Field>
      <button disabled={config.loading} className="btn-primary">Save signup settings</button>{saved && <p role="status">Saved.</p>}
    </form>
    {data.loading ? <Spinner /> : data.data?.length ? data.data.map(row => <article className="tile space-y-2" key={row.id}><p className="font-semibold">{row.squad} · {row.captain}</p><p className="whitespace-pre-wrap text-sm text-ops-mute">{row.gamer_tags}</p><Badge>{row.status}</Badge><div className="flex flex-wrap gap-2"><button className="btn-primary" onClick={() => review(row.id,'confirmed')}>Confirm squad</button><button className="btn-ghost" onClick={() => review(row.id,'declined')}>Decline squad</button></div></article>) : !data.error && <Empty>No squad entries yet.</Empty>}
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
  const item = scrims.data?.find(a => String(a.id) === id)
  const featured = draft || clip.data || { url: '', caption: '' }
  const save = async (e) => {
    e.preventDefault(); setError(''); setSaved(false)
    try { await api.put('/api/community/admin/clip', { ...featured, url: featured.url.trim().split(/[?#]/)[0] }); setSaved(true); clip.reload() } catch(x) { setError(x.message) }
  }
  return <div className="space-y-8"><Heading>Community</Heading>
    <section className="space-y-4"><h2 className="font-display text-2xl font-bold">Scrim sign-ups</h2>
      <p className="text-ops-mute">Set the start time and open sign-ups in Announcements, then configure the deadline and slots here.</p>
      <ErrorBox message={scrims.error} /><Field label="Published scrim"><select className="input" value={id} onChange={e => setId(e.target.value)}><option value="">Choose a scrim</option>{scrims.data?.filter(x => x.scrim).map(a => <option key={a.id} value={a.id}>{a.title}</option>)}</select></Field>
      {item && <ScrimAdmin key={item.id} item={item} />}
    </section>
    {hasRole('content_admin') && <section className="space-y-4"><h2 className="font-display text-2xl font-bold">Featured TikTok clip</h2>
      <ErrorBox message={error || clip.error} /><form className="card space-y-3" onSubmit={save}>
        <Field label="Full TikTok video URL"><input className="input" type="url" required value={featured.url} onChange={e => setDraft({ ...featured, url: e.target.value })} /></Field>
        <Field label="Highlight caption"><textarea className="input" required minLength={3} maxLength={300} value={featured.caption} onChange={e => setDraft({ ...featured, caption: e.target.value })} /></Field>
        <button className="btn-primary">Feature clip</button>{saved && <p role="status">Homepage clip updated.</p>}
      </form></section>}
  </div>
}
