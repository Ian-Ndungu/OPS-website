import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, fmtDate, kes } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Badge, Empty, ErrorBox, Field, Spinner, useAsync } from '../components/ui'
import { Podium, Standings, TeamLogo } from '../components/Leaderboard'
import { FeaturedHighlight, ScrimSignup } from './Community'
import AwaitingApproval from './AwaitingApproval'
import MemberAccess from '../components/MemberAccess'
import SeatRing from '../components/SeatRing'
import { HeroFrame } from '../components/Motion'
import { HomeActivity, HomeCommunity } from '../components/HomeSections'

const CAT_TONE = { 'Important Notices': 'tone-bad', Maintenance: 'tone-warn', 'Tournament Updates': 'tone-info', 'Mythic Circle': 'tone-ok' }
const CategoryChip = ({ c }) => <span className={`badge ${CAT_TONE[c] || 'tone-mute'}`}>{c}</span>

export function AnnouncementCard({ a, lead = false }) {
  return (
    <Link to={`/announcements/${a.slug}`}
      className={`group block overflow-hidden rounded-[28px] bg-ops-card transition-colors hover:bg-ops-raised ${lead && a.image ? 'md:grid md:grid-cols-5' : ''}`}>
      {a.image && <img src={a.image} alt="" className={`w-full bg-ops-raised object-contain ${lead ? 'h-56 md:col-span-2 md:h-full md:max-h-96' : 'h-44'}`} />}
      <div className={`p-6 ${lead && a.image ? 'md:col-span-3' : ''}`}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <CategoryChip c={a.category} />
          {a.pinned && <span className="badge tone-warn">Pinned</span>}
        </div>
        <h3 className={`font-display font-bold leading-tight text-white ${lead ? 'text-3xl' : 'text-xl'}`}>{a.title}</h3>
        <p className={`mt-2 text-slate-400 ${lead ? 'text-base' : 'line-clamp-2 text-sm'}`}>{a.summary}</p>
        <div className="mt-4 text-sm text-ops-mute">{fmtDate(a.published_at)}{a.author ? ` by ${a.author}` : ''}</div>
      </div>
    </Link>
  )
}

function LatestResult({ t }) {
  if (!t) return <div className="rounded-[32px] bg-ops-card p-5 sm:p-8 text-ops-mute">No results have been published yet. They appear here as soon as an admin publishes them.</div>
  return (
    <Link to={`/results/${t.id}`} className="block rounded-[32px] bg-ops-card p-6 transition-colors hover:bg-ops-raised sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <span className="badge tone-ok">Latest official result</span>
        <span className="text-sm text-ops-mute">{fmtDate(t.starts_on)}</span>
      </div>
      <h2 className="mt-4 font-display text-3xl font-bold leading-tight text-white">{t.name}</h2>
      <p className="text-sm text-ops-mute">{t.game}{t.game_mode ? `, ${t.game_mode}` : ''}</p>
      <ol className="mt-5 space-y-2">
        {t.podium.map((p) => (
          <li key={p.team_id} className={`flex items-center gap-4 rounded-2xl px-4 py-3 ${p.rank === 1 ? 'bg-ops-accent text-ops-on-accent' : 'bg-ops-raised'}`}>
            <span className="num w-6 font-display text-2xl font-extrabold">{p.rank}</span>
            <TeamLogo team={p} size="h-9 w-9" />
            <span className="min-w-0 flex-1 truncate font-semibold">{p.team}</span>
            <span className="num font-display text-lg font-bold">{p.total_points}<span className="ml-1 text-xs font-medium opacity-70">pts</span></span>
          </li>
        ))}
      </ol>
      <div className="mt-5 text-sm font-semibold text-ops-link">See full standings and every match</div>
    </Link>
  )
}

const eatDate = new Intl.DateTimeFormat('en-KE', { timeZone: 'Africa/Nairobi', dateStyle: 'full', timeStyle: 'short' })

function ScheduledScrim({ post }) {
  const { at, mode, signup_open: open } = post.scrim
  const { user } = useAuth()
  const signup = useAsync(() => api.get(`/api/community/scrims/${post.id}`), [post.id, user?.id])
  const canEnter = signup.data ? signup.data.open && signup.data.available !== 0 : open
  return <article className="grid overflow-hidden rounded-[28px] border border-ops-line bg-ops-card md:grid-cols-[1.3fr_1fr]">
    <div className="space-y-4 p-6 sm:p-8">
      <span className={`badge ${canEnter === true ? 'tone-ok' : 'tone-info'}`}>{signup.data?.available === 0 ? 'Slots filled' : canEnter === true ? 'Sign-ups open' : canEnter === false ? 'Sign-ups closed' : 'See announcement for sign-ups'}</span>
      <h3 className="font-display text-2xl font-bold text-white">{post.title}</h3>
      <time className="block font-semibold text-ops-link" dateTime={at}>{eatDate.format(new Date(at))} EAT</time>
      {mode && <p className="text-sm font-semibold">{mode}</p>}
      <p className="text-sm leading-relaxed text-ops-mute">{post.summary}</p>
      {signup.data && <p className="text-sm text-ops-mute">{user && signup.data.available != null && `${signup.data.available} available entry slots · `}Deadline {eatDate.format(new Date(signup.data.deadline))} EAT</p>}
      <Link className="btn-primary" to={`/announcements/${post.slug}`}>{canEnter === true ? 'View sign-up details' : 'Read scrim announcement'}</Link>
    </div>
    {post.image && <img src={post.image} alt="" className="h-56 w-full bg-ops-raised object-contain md:h-full md:max-h-96" />}
  </article>
}

export function Home() {
  const { user, ready } = useAuth()
  const news = useAsync(() => api.get('/api/announcements/latest?limit=4'))
  const results = useAsync(() => api.get('/api/results?status=completed'))
  const next = useAsync(() => api.get('/api/announcements/next-scrim'))
  const plans = useAsync(() => user ? api.get('/api/mythic/plans') : null, [user?.id])
  const plan = plans.data?.plans?.[0]
  const [lead, ...rest] = news.data || []
  return (
    <div className="space-y-16">
      <HeroFrame className="home-arena relative isolate overflow-hidden rounded-[30px] border border-ops-line bg-ops-card px-6 py-12 text-white sm:px-12 sm:py-16" aria-labelledby="home-heading">
        <svg className="pointer-events-none absolute -right-20 top-1/2 -z-10 w-[34rem] max-w-none -translate-y-1/2 text-ops-link opacity-15 sm:right-0" viewBox="0 0 480 480" fill="none" aria-hidden="true"><path d="M240 25 455 160v160L240 455 25 320V160L240 25Z M240 65 415 175v130L240 415 65 305V175L240 65Z M240 110 370 190v100l-130 80-130-80V190l130-80Z" stroke="currentColor"/><circle cx="240" cy="240" r="67" stroke="currentColor" strokeDasharray="5 8"/><path d="M240 152v176m-88-88h176" stroke="currentColor"/></svg>
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-[.24em] text-ops-link">OPS KE / Call of Duty: Mobile</p>
          <h1 id="home-heading" className="mt-4 text-balance font-display text-4xl font-extrabold leading-[.99] sm:text-6xl lg:text-7xl"><span className="hero-line">Play together.</span><span className="hero-line">Rise together.</span></h1>
          <p className="mt-5 max-w-lg text-base leading-relaxed text-[#bacacc] sm:text-lg">Find your squad, compete in clan scrims, and follow official tournament results from OPS KE.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            {ready && <Link to={user ? '/announcements?category=Scrims' : '/join-clan'} className="btn-primary !px-6 !py-3 text-base">{user ? 'Find a scrim' : 'Join clan'}</Link>}
            <Link to="/results" className="btn-ghost !px-6 !py-3 text-base">View results</Link>
          </div>
          {ready && <p className="mt-5 text-sm text-[#bacacc]">{user ? 'Stay match-ready. Register for scrims, follow team updates, and represent OPS KE. ' : 'Apply to join → Get an invite if approved → Create your account. '}<Link to="/clan-rules" className="font-semibold text-ops-link underline underline-offset-4">Read the clan rules</Link></p>}
        </div>
      </HeroFrame>
      <section className="space-y-5" aria-labelledby="next-scrim-heading">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="font-mono text-xs uppercase tracking-[.2em] text-ops-link">Match desk</p><h2 id="next-scrim-heading" className="mt-2 font-display text-3xl font-extrabold text-white sm:text-4xl">Next scrim</h2></div><Link className="btn-ghost" to="/announcements?category=Scrims">All scrim updates</Link></div>
        {next.loading ? <Spinner /> : next.data?.scrim ? <ScheduledScrim post={next.data} /> : <div className="space-y-4">
          <p className="text-sm text-ops-mute">{next.error ? 'The scrim schedule is unavailable right now.' : 'No upcoming scrim has been confirmed yet.'}</p>
          {results.loading ? <Spinner /> : results.error ? <ErrorBox message={results.error} /> : <LatestResult t={results.data?.[0]} />}
        </div>}
      </section>
      <FeaturedHighlight />
      <HomeActivity />
      <div className="flex flex-wrap gap-3"><Link className="btn-primary" to="/tournaments">Tournament registration</Link><Link className="btn-ghost" to="/season">Season standings & MVPs</Link></div>
      <section aria-label="Latest clan news">
        <div className="space-y-4">
          <div className="flex items-end justify-between">
            <h2 className="font-display text-2xl font-bold text-white">Latest from the clan</h2>
            <Link to="/announcements" className="text-sm font-semibold text-ops-link">All announcements</Link>
          </div>
          <ErrorBox message={news.error} />
          {news.loading && <Spinner />}
          {news.data && !news.data.length && <Empty>No announcements yet. New posts from admins appear here.</Empty>}
          {lead && <AnnouncementCard a={lead} lead />}
          {rest.length > 0 && (
            <ul className="divide-y divide-ops-line/60 rounded-[28px] bg-ops-card px-6">
              {rest.map((a) => (
                <li key={a.id}>
                  <Link to={`/announcements/${a.slug}`} className="flex items-center justify-between gap-4 py-4">
                    <div className="min-w-0"><div className="truncate font-semibold text-white">{a.title}</div><div className="text-sm text-ops-mute">{a.category}, {fmtDate(a.published_at)}</div></div>
                    <span className="text-ops-link" aria-hidden="true">&rsaquo;</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <section aria-label="Member services">
        <div className="rounded-[32px] bg-ops-card p-6 sm:p-8">
          <h2 className="font-display text-2xl font-bold text-white">Mythic Circle</h2>
          {!user ? <MemberAccess>Mythic Circle is for verified OPS KE clan members. Sign in to see plan details and member options.</MemberAccess> : plan ? (
            <>
              <div className="my-4"><SeatRing seats={plan.members} filled={plan.members - Math.min(plan.available_slots, plan.members)} open={Math.min(plan.available_slots, plan.members)} size={210}>
                <div className="num font-display text-3xl sm:text-5xl font-extrabold text-white">{Math.min(plan.available_slots, plan.members)}</div>
                <div className="text-sm text-ops-mute">seats open</div>
              </SeatRing></div>
              <p className="text-sm text-slate-300">{plan.members} players put in {kes(plan.monthly_kes)} a month for {plan.months} months. Everyone is paid {kes(plan.expected_payout_kes)} together at the end.</p>
              <Link to="/mythic-circle" className="btn-primary mt-5">Explore the circle</Link>
            </>
          ) : plans.loading ? <Spinner /> : <Link to="/mythic-circle" className="btn-ghost mt-4">Explore the circle</Link>}
        </div>
      </section>
      <HomeCommunity />
    </div>
  )
}

export function Login({ register = false }) {
  const { login, user, ready } = useAuth()
  const { hash, state } = useLocation()
  const invite = new URLSearchParams(hash.slice(1)).get('invite')
  const nav = useNavigate()
  const [f, setF] = useState({ email: '', password: '', gamer_tag: '' })
  const [pending, setPending] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    setErr(null); setBusy(true)
    try {
      if (register) {
        await api.post('/api/auth/register', { ...f, invite_token: invite })
        setF((current) => ({ ...current, password: '' }))
        setPending(true)
        return
      } else await login(f.email, f.password)
      const destination = state?.returnTo
      nav(typeof destination === 'string' && /^\/(?![\/\\])/.test(destination) && !destination.includes('\\') ? destination : '/dashboard', { replace: true })
    } catch (x) { setErr(x.message) }
    finally { setBusy(false) }
  }
  if (!ready) return <Spinner />
  if (user) return <Navigate to="/dashboard" replace />
  if (pending && register) return <AwaitingApproval username={f.gamer_tag} />
  if (register && !invite) return <section className="card mx-auto max-w-xl space-y-4"><h1 className="font-display text-3xl font-bold">Join OPSKe first</h1><p className="text-ops-mute">Apply to join the clan. If approved, an admin will send you a private link to create your website account.</p><Link to="/join-clan" className="btn-primary">Apply to join the clan</Link></section>
  return (
    <section className="member-auth relative isolate mx-auto max-w-5xl overflow-hidden rounded-[28px] border border-ops-line bg-ops-card text-white" aria-labelledby="member-access-heading">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ops-line px-5 py-4 sm:px-9">
        <span className="font-display font-bold tracking-widest">OPS KE <span className="ml-2 font-mono text-[10px] font-normal tracking-[.2em] text-ops-mute">/ MEMBER ACCESS</span></span>
        <Link className="text-sm text-slate-300 hover:text-ops-link" to="/">Back to home</Link>
      </div>
      <div className="approval-enter grid md:grid-cols-[.95fr_1.05fr]">
        <div className="flex flex-col justify-between gap-7 px-5 py-7 sm:px-9 md:border-r md:border-ops-line md:py-10">
          <div className="max-w-sm">
            <p className="font-mono text-xs uppercase tracking-[.24em] text-ops-link">{register ? 'Private invitation' : 'Approved members'}</p>
            <h1 id="member-access-heading" className="mt-3 font-display text-3xl font-extrabold sm:text-5xl">{register ? 'Create your account' : 'Welcome back'}</h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-300 sm:text-base">{register ? 'Use the email from your approved clan application. Once your website account is reviewed, you can sign in.' : 'Sign in to register for scrims and tournaments and open your OPS KE member area.'}</p>
          </div>
          <div className="hidden items-center gap-4 border-t border-ops-line pt-5 md:flex" aria-hidden="true">
            <div className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full border border-ops-line text-ops-link">
              <div className="approval-orbit absolute inset-0 rounded-full border border-transparent border-t-ops-accent" />
              <svg width="18" height="20" viewBox="0 0 34 38" fill="none"><path stroke="currentColor" strokeWidth="2" d="M17 2 30 7v9c0 8-5 14-13 19C9 30 4 24 4 16V7L17 2Z"/><path stroke="currentColor" strokeWidth="2" d="m11 18 4 4 8-9"/></svg>
            </div>
            <span className="font-mono text-xs uppercase tracking-[.18em] text-ops-mute">One team. One mission.</span>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-5 border-t border-ops-line bg-ops-raised/60 px-5 py-7 sm:px-9 md:border-t-0 md:py-10" aria-label={register ? 'Create account' : 'Member login'} aria-busy={busy}>
          <ErrorBox message={err} />
          {!register && state?.passwordReset && <p role="status" className="text-sm">Password updated. You can now log in.</p>}
          {register && <Field label="Gamer tag"><input className="input" required value={f.gamer_tag} onChange={set('gamer_tag')} autoComplete="nickname" /></Field>}
          <Field label="Email"><input className="input" type="email" required value={f.email} onChange={set('email')} autoComplete="email" /></Field>
          <div>
            <label className="label" htmlFor="account-password">Password</label>
            <div className="relative">
              <input id="account-password" className="input pr-14" type={showPassword ? 'text' : 'password'} required minLength={8} value={f.password} onChange={set('password')} autoComplete={register ? 'new-password' : 'current-password'} />
              <button type="button" className="absolute inset-y-0 right-1 flex w-11 items-center justify-center rounded-lg text-ops-mute hover:text-white" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} aria-controls="account-password">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                  <circle cx="12" cy="12" r="3" />
                  {showPassword && <path d="m3 3 18 18" />}
                </svg>
              </button>
            </div>
          </div>
          {!register && <Link className="block text-right text-sm font-semibold text-ops-link hover:underline" to="/forgot-password">Forgot password?</Link>}
          <button disabled={busy} className="btn-primary w-full !py-3">{busy ? (register ? 'Creating account…' : 'Signing in…') : register ? 'Create account' : 'Log in'}</button>
          <p className="border-t border-ops-line pt-5 text-sm text-slate-300">{register ? <>Already have an account? <Link className="font-semibold text-ops-link hover:underline" to="/login">Log in</Link></> : <>New to OPS KE? <Link className="font-semibold text-ops-link hover:underline" to="/join-clan">Apply to join</Link></>}</p>
        </form>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------ Results */
export function Results() {
  const [f, setF] = useState({ game: '', mode: '', tournament_id: '', date_from: '', date_to: '', status: '' })
  const filters = useAsync(() => api.get('/api/results-filters'))
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString()
  const { data, loading, error } = useAsync(() => api.get(`/api/results?${qs}`), [qs])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white">Tournament results</h1>
        <p className="mt-2 max-w-[60ch] text-slate-300">Only results published by OPS admins appear here. Corrections are tracked, and standings are recalculated from the published matches.</p>
      </div>
      <div className="grid gap-3 rounded-[28px] bg-ops-card p-4 sm:grid-cols-2 lg:grid-cols-6">
        <select className="input" value={f.game} onChange={set('game')} aria-label="Game"><option value="">All games</option>{filters.data?.games.map((g) => <option key={g}>{g}</option>)}</select>
        <select className="input" value={f.mode} onChange={set('mode')} aria-label="Mode"><option value="">All modes</option><option value="battle_royale">Battle Royale</option><option value="multiplayer">Multiplayer</option></select>
        <select className="input" value={f.tournament_id} onChange={set('tournament_id')} aria-label="Tournament"><option value="">All tournaments</option>{filters.data?.tournaments.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <input className="input" type="date" value={f.date_from} onChange={set('date_from')} aria-label="From date" />
        <input className="input" type="date" value={f.date_to} onChange={set('date_to')} aria-label="To date" />
        <select className="input" value={f.status} onChange={set('status')} aria-label="Status"><option value="">All statuses</option><option value="completed">Completed</option><option value="upcoming">Upcoming</option></select>
      </div>
      {loading && <Spinner />}<ErrorBox message={error} />
      {data && !data.length && <Empty>No published results match these filters. Try clearing one.</Empty>}
      <div className="grid gap-5 lg:grid-cols-2">
        {data?.map((t) => (
          <Link key={t.id} to={`/results/${t.id}`} className="block rounded-[32px] bg-ops-card p-6 transition-colors hover:bg-ops-raised sm:p-7">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <Badge status={t.event_status}>{t.event_status}</Badge>
              <span className="badge tone-mute">{t.mode === 'battle_royale' ? 'Battle Royale' : 'Multiplayer'}</span>
            </div>
            <h2 className="mt-3 font-display text-3xl font-bold leading-tight text-white">{t.name}</h2>
            <p className="mb-6 text-sm text-ops-mute">{t.game}{t.game_mode ? `, ${t.game_mode}` : ''}. {fmtDate(t.starts_on)}. {t.team_count} teams.</p>
            <Podium top={t.podium} />
            {t.mvp_player && <div className="mt-5 text-sm text-ops-mute">MVP <span className="font-semibold text-ops-link">{t.mvp_player}</span></div>}
          </Link>
        ))}
      </div>
    </div>
  )
}

export function ResultDetail() {
  const { id } = useParams()
  const { data: t, loading, error } = useAsync(() => api.get(`/api/results/${id}`), [id])
  if (loading) return <Spinner />
  if (error) return <ErrorBox message={error} />
  const br = t.mode === 'battle_royale'
  return (
    <div className="space-y-10">
      <div>
        <Link to="/results" className="text-sm font-semibold text-ops-link">All results</Link>
        <h1 className="mt-3 font-display text-3xl sm:text-5xl font-extrabold leading-tight text-white">{t.name}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-ops-mute">
          <Badge status={t.event_status}>{t.event_status}</Badge>
          <span>{t.game}{t.game_mode ? `, ${t.game_mode}` : ''}. {fmtDate(t.starts_on)}.</span>
          {t.mvp_player && <span>MVP <span className="font-semibold text-ops-link">{t.mvp_player}</span></span>}
        </div>
      </div>
      <div className="rounded-[32px] bg-ops-card p-6 sm:p-8"><Podium top={t.standings.slice(0, 3)} /></div>
      <section><h2 className="mb-4 font-display text-3xl font-bold text-white">Overall standings</h2><Standings rows={t.standings} mode={t.mode} /></section>
      <section className="space-y-4">
        <h2 className="font-display text-3xl font-bold text-white">Match by match</h2>
        {t.matches.map((m) => (
          <div key={m.match_no} className="rounded-[28px] bg-ops-card p-6">
            <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
              <h3 className="font-display text-2xl font-bold text-white">Match {m.match_no}</h3>
              {m.game_mode && <span className="badge tone-mute">{m.game_mode}</span>}
              <span className="text-sm text-ops-mute">Winner <span className="font-semibold text-white">{m.winner}</span></span>
              {m.mvp_player && <span className="text-sm text-ops-mute">MVP <span className="font-semibold text-ops-link">{m.mvp_player}</span></span>}
            </div>
            {br ? (
              <div className="overflow-x-auto"><table className="w-full min-w-[440px] text-sm">
                <thead className="text-left text-ops-mute"><tr><th className="py-2 font-medium">Place</th><th className="font-medium">Team</th><th className="font-medium">Kills</th><th className="font-medium">Placement pts</th><th className="font-medium">Kill pts</th><th className="font-medium">Total</th></tr></thead>
                <tbody>{m.entries.map((e) => <tr key={e.team_id} className="border-t border-ops-line/60"><td className="num py-2.5 font-display text-lg font-bold">{e.placement}</td><td className="font-medium text-white">{e.team}</td><td className="num">{e.kills}</td><td className="num">{e.placement_points}</td><td className="num">{e.kill_points}</td><td className="num font-bold text-ops-link">{e.total}</td></tr>)}</tbody>
              </table></div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-4 py-2 sm:gap-8">
                <span className={`font-display text-2xl font-bold ${m.winner === m.team_a ? 'text-white' : 'text-ops-mute'}`}>{m.team_a}</span>
                <span className="num rounded-full bg-ops-accent px-6 py-2 font-display text-3xl font-extrabold text-ops-on-accent">{m.score_a} : {m.score_b}</span>
                <span className={`font-display text-2xl font-bold ${m.winner === m.team_b ? 'text-white' : 'text-ops-mute'}`}>{m.team_b}</span>
              </div>
            )}
            {m.screenshot && <a href={`/uploads/${m.screenshot}`} target="_blank" rel="noreferrer" className="link mt-3 inline-block text-sm">View match screenshot</a>}
          </div>
        ))}
      </section>
    </div>
  )
}

/* ------------------------------------------------------ Announcements */
export function Announcements() {
  const [q, setQ] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  const cat = searchParams.get('category') || ''
  const setCat = (value) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set('category', value)
    else next.delete('category')
    setSearchParams(next)
  }
  const cats = useAsync(() => api.get('/api/announcements/categories'))
  const { data, loading, error } = useAsync(
    () => api.get(`/api/announcements?${new URLSearchParams({ ...(q && { q }), ...(cat && { category: cat }) })}`), [q, cat])
  const lead = data?.find((a) => a.pinned) || data?.find((a) => a.featured) || data?.[0]
  const rest = data?.filter((a) => a !== lead) || []
  return (
    <div className="space-y-8">
      <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white">Announcements</h1>
      <div className="space-y-4">
        <input className="input max-w-md !rounded-full !px-5" placeholder="Search announcements" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search announcements" />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
          {['', ...(cats.data || [])].map((c) => (
            <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c}
              className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${cat === c ? 'bg-ops-accent text-ops-on-accent' : 'bg-ops-card text-slate-300 hover:bg-ops-raised'}`}>{c || 'All'}</button>
          ))}
        </div>
      </div>
      {loading && <Spinner />}<ErrorBox message={error} />
      {data && !data.length && <Empty>No announcements match. Try another category or search.</Empty>}
      {lead && <AnnouncementCard a={lead} lead />}
      {rest.length > 0 && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{rest.map((a) => <AnnouncementCard key={a.id} a={a} />)}</div>}
    </div>
  )
}

export function AnnouncementDetail() {
  const { slug } = useParams()
  const { data: a, loading, error } = useAsync(() => api.get(`/api/announcements/${slug}`), [slug])
  if (loading) return <Spinner />
  if (error) return <ErrorBox message={error} />
  return (
    <article className="mx-auto max-w-3xl">
      <Link to="/announcements" className="text-sm font-semibold text-ops-link">All announcements</Link>
      {a.image && <img src={a.image} alt="" className="mt-5 h-auto w-full rounded-[28px] bg-ops-raised object-contain" />}
      <div className="mt-6 flex flex-wrap gap-2"><CategoryChip c={a.category} />{a.pinned && <span className="badge tone-warn">Pinned</span>}</div>
      <h1 className="mt-3 font-display text-3xl sm:text-5xl font-extrabold leading-tight text-white">{a.title}</h1>
      <p className="mt-2 text-sm text-ops-mute">{fmtDate(a.published_at)}{a.author ? ` by ${a.author}` : ''}</p>
      {a.category === 'Scrims' && <ScrimSignup key={a.id} id={a.id} />}
      {/* Server-sanitised HTML (bleach allow-list) */}
      {a.scrim && <p className="mt-4 text-sm text-ops-link"><time dateTime={a.scrim.at}>{eatDate.format(new Date(a.scrim.at))} EAT</time>{a.scrim.mode && ` · ${a.scrim.mode}`}</p>}
      <div className="prose-ops mt-6" dangerouslySetInnerHTML={{ __html: a.content_html }} />
    </article>
  )
}
