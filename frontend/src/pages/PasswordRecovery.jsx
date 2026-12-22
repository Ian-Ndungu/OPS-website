import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ErrorBox, Field } from '../components/ui'
import { api } from '../lib/api'

export default function PasswordRecovery({ reset = false }) {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const token = new URLSearchParams(hash.slice(1)).get('token')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (reset && password !== confirmation) {
      setError('Your passwords need to match.')
      return
    }
    setError('')
    setBusy(true)
    try {
      if (reset) {
        await api.post('/api/auth/reset-password', { token, password })
        navigate('/login', { replace: true, state: { passwordReset: true } })
      } else {
        const result = await api.post('/api/auth/forgot-password', { email })
        setNotice(result.message)
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return <section className="member-auth mx-auto max-w-lg rounded-[28px] border border-ops-line bg-ops-card px-5 py-8 sm:px-9" aria-labelledby="recovery-heading">
    <p className="font-display font-bold tracking-widest text-ops-link">OPS KE</p>
    <h1 id="recovery-heading" className="mt-3 font-display text-3xl font-extrabold">
      {reset ? 'Set a new password' : 'Forgot password?'}
    </h1>
    <p className="mt-3 text-sm text-ops-mute">
      {reset ? 'Choose a new password for your OPS KE account.' : 'Enter the email address you use to sign in.'}
    </p>
    <div className="mt-6">
      <ErrorBox message={error} />
      {reset && !token ? <p>This reset link is incomplete. <Link className="text-ops-link underline" to="/forgot-password">Request a new link</Link>.</p>
        : notice ? <p role="status">{notice}</p>
          : <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
            {reset ? <>
              <Field label="New password">
                <input className="input" type="password" minLength={8} maxLength={72} required autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
              </Field>
              <Field label="Confirm new password">
                <input className="input" type="password" required autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} />
              </Field>
            </> : <Field label="Account email">
              <input className="input" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
            </Field>}
            <button className="btn-primary w-full" disabled={busy}>
              {reset ? (busy ? 'Saving…' : 'Save new password') : (busy ? 'Sending…' : 'Email me a reset link')}
            </button>
          </form>}
    </div>
    <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm">
      <Link className="text-ops-link hover:underline" to="/login">Back to login</Link>
      {reset && token && <Link className="text-ops-link hover:underline" to="/forgot-password">Request a new link</Link>}
    </div>
  </section>
}
