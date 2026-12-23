import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { ErrorBox, Field, Spinner } from '../components/ui'

function FormSection({ number, title, children }) {
  return <fieldset className="space-y-4 border-t border-ops-line pt-4">
    <legend className="pr-3 font-display text-lg font-bold text-white">
      <span aria-hidden="true" className="mr-2 font-mono text-xs text-ops-link">{number}</span>{title}
    </legend>
    {children}
  </fieldset>
}

function ApplicationReceipt({ receipt }) {
  const heading = useRef(null)
  const [copyMessage, setCopyMessage] = useState('')
  const path = `/application-status#status=${encodeURIComponent(receipt.status_token)}`
  const privateUrl = window.location.origin + path
  useEffect(() => { heading.current?.focus() }, [])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(privateUrl)
      setCopyMessage('Private link copied.')
    } catch {
      setCopyMessage('Select and copy the private link from the field below.')
    }
  }

  return <div className="approval-enter mx-auto max-w-xl space-y-5 px-5 py-8 sm:px-9 sm:py-12">
    <span className="badge tone-warn">Pending review</span>
    <h1 id="join-heading" ref={heading} tabIndex={-1} className="font-display text-3xl font-extrabold text-white sm:text-4xl">Request received</h1>
    <p className="text-ops-mute">Application #{receipt.id} is with the OPS KE clan reviewers. They’ll use your contact details if they need anything else.</p>
    <div className="space-y-3 rounded-2xl bg-ops-raised/60 p-4 sm:p-5">
      <p className="text-sm text-ops-mute">Save this link to check the decision later. Anyone with the link can see your status, so keep it private.</p>
      <Field label="Private status link"><input readOnly className="input" value={privateUrl} onFocus={e => e.target.select()} /></Field>
      <div className="flex flex-wrap gap-3">
        <Link className="btn-primary" to={path}>View application status</Link>
        <button className="btn-ghost" type="button" onClick={copy}>Copy link</button>
      </div>
      <p role="status" className="text-sm text-ops-mute">{copyMessage}</p>
    </div>
  </div>
}

export default function JoinClan() {
  const { user, ready } = useAuth()
  if (!ready) return <Spinner />
  if (user) return <section className="mx-auto max-w-2xl space-y-5 rounded-[28px] border border-ops-line bg-ops-card p-6 sm:p-9">
    <p className="text-sm font-semibold text-ops-link">OPS KE member area</p>
    <h1 className="font-display text-3xl font-extrabold">Ready for your next match, {user.gamer_tag}?</h1>
    <p className="text-ops-mute">Find the next scrim, check your entries, or register for an upcoming tournament.</p>
    <div className="flex flex-wrap gap-3">
      <Link className="btn-primary" to="/announcements?category=Scrims">Find a scrim</Link>
      <Link className="btn-ghost" to="/my-scrims">My scrim entries</Link>
      <Link className="btn-ghost" to="/tournaments">Tournaments</Link>
    </div>
  </section>
  return <ClanApplication />
}

function ClanApplication() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    const data = new FormData(e.currentTarget)
    const file = data.get('screenshot')
    if (!(file instanceof File) || !file.size) { setError('Choose a CODM account profile screenshot.'); return }
    if (file.size > 5 * 1024 * 1024) { setError('Screenshot must be 5 MB or smaller.'); return }
    setBusy(true)
    setError('')
    try { setReceipt(await api.form('/api/clan/requests', data)) }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }

  return <section className="mx-auto max-w-5xl overflow-hidden rounded-[28px] border border-ops-line bg-ops-card" aria-labelledby="join-heading">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ops-line px-5 py-4 sm:px-9">
      <span className="font-display font-bold tracking-widest text-white">OPS KE <span className="ml-2 font-mono text-[10px] font-normal tracking-[.2em] text-ops-mute">/ RECRUITMENT</span></span>
      <Link className="link text-sm" to={receipt ? '/' : '/login'}>{receipt ? 'Back to home' : 'Member login'}</Link>
    </header>

    {receipt ? <ApplicationReceipt receipt={receipt} /> : <div className="approval-enter flex flex-col lg:flex-row">
      <div className="space-y-6 px-5 py-7 sm:px-9 lg:w-[35%] lg:border-r lg:border-ops-line lg:py-10">
        <div>
          <p className="font-mono text-xs uppercase tracking-[.2em] text-ops-link">Call of Duty: Mobile</p>
          <h1 id="join-heading" className="mt-3 font-display text-3xl font-extrabold text-white sm:text-4xl">Join OPS KE</h1>
          <p className="mt-4 text-sm leading-relaxed text-ops-mute sm:text-base">Apply with your CODM account profile. No website account is required to send a request.</p>
        </div>
        <aside className="space-y-2 border-l-2 border-ops-accent/60 pl-4">
          <h2 className="font-display text-lg font-bold text-white">Before you apply</h2>
          <p className="text-sm leading-relaxed text-ops-mute">Clan Wars participation is mandatory. Stay active, respect teammates, and play fairly. Seven days inactive without notice can lead to removal.</p>
          <Link className="link inline-block py-2 text-sm font-semibold" to="/clan-rules">Read all 8 clan rules →</Link>
        </aside>
      </div>

      <form onSubmit={submit} aria-busy={busy} aria-label="Clan application" className="min-w-0 flex-1 space-y-7 border-t border-ops-line bg-ops-raised/40 px-5 py-7 sm:px-9 lg:border-t-0 lg:py-10">
        <ErrorBox message={error} />
        <FormSection number="01" title="CODM profile">
          <Field label="Game / division"><input className="input" name="game" required minLength={2} maxLength={80} placeholder="e.g. Call of Duty: Mobile" /></Field>
          <Field label="CODM UID"><input className="input" name="player_id" required inputMode="numeric" maxLength={80} /></Field>
          <Field label="Updated in-game name"><input className="input" name="gamer_tag" required minLength={2} maxLength={64} /></Field>
          <Field label="Clan tag added to your name"><input className="input" name="clan_tag" required maxLength={32} /></Field>
        </FormSection>

        <FormSection number="02" title="Contact details">
          <Field label="Email"><input className="input" name="email" type="email" autoComplete="email" required maxLength={255} /></Field>
          <Field label="WhatsApp number"><input className="input" name="whatsapp_number" type="tel" autoComplete="tel" required maxLength={40} placeholder="+254 712 345 678" /></Field>
          <Field label="Discord username"><input className="input" name="discord_name" required maxLength={33} autoCapitalize="none" spellCheck={false} placeholder="Your username, not your display name" /></Field>
        </FormSection>

        <FormSection number="03" title="Your application">
          <Field label="Why do you want to join?"><textarea className="input min-h-28" name="message" required minLength={20} maxLength={3000} placeholder="Tell us about your experience, usual play times, and what you can bring to the clan." /></Field>
          <div className="rounded-2xl border border-ops-line bg-ops-card p-4">
            <Field label="CODM account profile screenshot"><input className="input" name="screenshot" type="file" accept="image/png,image/jpeg,image/webp" required aria-describedby="codm-screenshot-help" /></Field>
            <p id="codm-screenshot-help" className="mt-2 text-sm leading-relaxed text-ops-mute">Show your updated in-game name with the clan tag and your CODM UID. PNG, JPEG, or WebP, up to 5 MB. Only clan reviewers can view your application.</p>
          </div>
          <label className="flex items-start gap-3 rounded-xl bg-ops-card p-3 text-sm"><input className="mt-1" type="checkbox" name="name_updated" value="true" required /><span>My CODM profile name includes the clan tag, and my screenshot shows the updated name.</span></label>
        </FormSection>

        <div className="space-y-3">
          <button className="btn-primary w-full !py-3" disabled={busy}>{busy ? 'Sending request…' : 'Request to join OPS KE'}</button>
          <p className="text-sm text-ops-mute">If your request is approved, an admin will send you a private invitation to create your website account.</p>
        </div>
      </form>
    </div>}
  </section>
}
