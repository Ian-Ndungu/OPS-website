import { Link } from 'react-router-dom'
import { api, label } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Badge, Empty, ErrorBox, Spinner, useAsync } from '../components/ui'

const eat = new Intl.DateTimeFormat('en-KE', {
  timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short',
})
const dateLabel = value => value ? `${eat.format(new Date(value))} EAT` : 'Schedule to be announced'
const statusLabels = { pending: 'Awaiting approval', confirmed: 'Confirmed', approved: 'Approved', declined: 'Declined' }

function RegistrationHeading({ title, count, to, children }) {
  return <div className="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h2 className="font-display text-2xl font-bold">{title}{count != null && <span className="ml-2 text-base font-normal text-ops-mute">({count})</span>}</h2>
      <p className="mt-2 text-sm text-ops-mute">{children}</p>
    </div>
    <Link className="btn-ghost" to={to}>Find {title.toLowerCase()}</Link>
  </div>
}

export default function MemberDashboard() {
  const { user } = useAuth()
  const scrims = useAsync(() => api.get('/api/community/scrims/my-entries'), [user.id])
  const tournaments = useAsync(() => api.get('/api/tournament-registration/my-entries'), [user.id])
  const refreshing = scrims.loading || tournaments.loading

  return <div className="space-y-9">
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-ops-line pb-6">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-ops-link">OPS KE member dashboard</p>
        <h1 className="mt-2 break-words font-display text-3xl font-extrabold sm:text-4xl">Your next match, {user.gamer_tag}.</h1>
        <p className="mt-3 max-w-xl text-ops-mute">Follow your registrations and see which entries clan leaders have approved.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost" disabled={refreshing} onClick={() => { scrims.reload(); tournaments.reload() }}>
          {refreshing ? 'Refreshing…' : 'Refresh status'}
        </button>
        <Link className="btn-ghost" to="/dashboard/mythic-circle">My circle</Link>
      </div>
    </header>

    <section className="space-y-4" aria-label="My scrim registrations">
      <RegistrationHeading title="Scrims" count={scrims.data?.length} to="/announcements?category=Scrims">
        Each confirmed individual or squad has a reserved slot.
      </RegistrationHeading>
      <ErrorBox message={scrims.error} />
      {scrims.loading ? <Spinner /> : scrims.data?.length ? <ul className="space-y-3">
        {scrims.data.map(entry => <li key={entry.id} className="rounded-2xl border border-ops-line bg-ops-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="break-words font-display text-xl font-bold">{entry.title}</h3>
              <p className="mt-2 text-sm text-ops-mute">{dateLabel(entry.starts_at)}</p>
            </div>
            <Badge status={entry.status}>{statusLabels[entry.status] || label(entry.status)}</Badge>
          </div>
          <p className="mt-3 break-words text-sm">{label(entry.entry_type)} entry · {entry.squad}</p>
          <Link className="mt-4 inline-block text-sm font-semibold text-ops-link hover:underline" to={`/announcements/${entry.slug}`}>Open scrim announcement</Link>
        </li>)}
      </ul> : !scrims.error && <Empty>You haven’t registered for a scrim yet.</Empty>}
    </section>

    <section className="space-y-4" aria-label="My tournament registrations">
      <RegistrationHeading title="Tournaments" count={tournaments.data?.length} to="/tournaments">
        Tournament links appear here when your entry is approved and organizers release them.
      </RegistrationHeading>
      <ErrorBox message={tournaments.error} />
      {tournaments.loading ? <Spinner /> : tournaments.data?.length ? <ul className="space-y-3">
        {tournaments.data.map(entry => <li key={entry.id} className="rounded-2xl border border-ops-line bg-ops-card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="break-words font-display text-xl font-bold">{entry.event.title}</h3>
              <p className="mt-2 text-sm text-ops-mute">{dateLabel(entry.event.starts_at)}</p>
            </div>
            <Badge status={entry.status}>{statusLabels[entry.status] || label(entry.status)}</Badge>
          </div>
          <p className="mt-3 break-words text-sm">Registered as {entry.ign}</p>
          {entry.status === 'approved' && !entry.links && <p className="mt-2 text-sm text-ops-mute">Your entry is approved. Tournament links are awaiting release.</p>}
          <div className="mt-4 flex flex-wrap gap-3">
            <Link className="btn-ghost" to={`/tournaments/${entry.event.id}`}>View tournament</Link>
            {entry.links?.discord && <a className="btn-primary" href={entry.links.discord} target="_blank" rel="noopener noreferrer">Tournament Discord</a>}
            {entry.links?.whatsapp && <a className="btn-ghost" href={entry.links.whatsapp} target="_blank" rel="noopener noreferrer">Tournament WhatsApp</a>}
          </div>
        </li>)}
      </ul> : !tournaments.error && <Empty>You haven’t registered for a tournament yet.</Empty>}
    </section>
  </div>
}
