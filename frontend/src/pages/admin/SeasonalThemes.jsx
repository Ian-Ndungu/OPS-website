import { useEffect, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { ErrorBox, Field, Spinner } from '../../components/ui'
import { SeasonalLogo, useSeasonal } from '../../components/seasonal/SeasonalProvider'

const effectLabels = { particles: 'Floating particles / snowfall', atmosphere: 'Ambient lighting, fog and frost', logo: 'Seasonal logo treatment', welcome: 'Once-per-session welcome', fireworks: 'New Year fireworks', lights: 'Festive lights / lanterns' }
export default function SeasonalThemes() {
  const { hasRole } = useAuth()
  return hasRole('super_admin') ? <Manager /> : <ErrorBox message="Seasonal themes are managed by super admins." />
}
function Manager() {
  const reduced = useReducedMotion()
  const [config, setConfig] = useState(null)
  const [saved, setSaved] = useState(null)
  const [selected, setSelected] = useState('new-year')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const { preview, setPreview } = useSeasonal()
  const load = async () => {
    setError('')
    try { const data = await api.get('/api/admin/seasonal'); setConfig(data); setSaved(data) } catch (e) { setError(e.message) }
  }
  useEffect(() => { load(); return () => setPreview(null) }, [])
  const theme = config?.themes.find(t => t.id === selected)
  const change = (key, value) => { setNotice(''); setConfig(c => ({ ...c, themes: c.themes.map(t => t.id === selected ? { ...t, [key]: value } : t) })) }
  const persist = async next => {
    setBusy(true); setError(''); setNotice('')
    try {
      const data = await api.put('/api/admin/seasonal', next)
      setConfig(data); setSaved(data); setNotice(data.mode === 'off' ? 'Default OPS KE appearance restored.' : 'Seasonal settings saved.')
      window.dispatchEvent(new Event('ops-seasonal-updated'))
      setPreview(null)
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  const upload = async (key, file) => {
    if (!file) return
    if (file.size > 5 * 1024 * 1024) { setError('Choose a PNG, JPEG or WebP image up to 5 MB.'); return }
    setBusy(true); setError('')
    try { const body = new FormData(); body.append('file', file); const data = await api.form('/api/admin/seasonal/upload', body); change(key, data.url) }
    catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  if (!config) return <section className="space-y-4"><h1 className="text-3xl font-bold">Seasonal themes</h1>{error ? <><ErrorBox message={error} /><button className="btn-ghost" onClick={load}>Retry</button></> : <Spinner />}</section>
  return <section className="space-y-6 pb-16">
    <header><p className="font-mono text-xs tracking-widest text-ops-link">OPS KE / SEASONAL OPERATIONS</p><h1 className="mt-2 text-3xl font-extrabold">Seasonal themes</h1><p className="mt-2 max-w-2xl text-sm text-ops-mute">Limited-time atmosphere. The same OPS KE. Schedules use Africa/Nairobi time; end dates include the entire day.</p></header>
    <ErrorBox message={error} />{reduced && <p className="rounded-xl bg-ops-raised p-3 text-sm text-ops-mute">This device has reduced motion enabled. Theme previews show static decorations instead of animation.</p>}{notice && <p role="status" className="tone-ok rounded-xl p-3 text-sm">{notice}</p>}
    <div className="card space-y-4">
      <Field label="Website seasonal mode"><select className="input" value={config.mode} onChange={e => setConfig({ ...config, mode: e.target.value, manual_theme: config.manual_theme || selected })}>
        <option value="auto">Automatic holiday schedules</option><option value="manual">Manual override</option><option value="off">Off — default appearance</option>
      </select></Field>
      {config.mode === 'manual' && <><Field label="Manually active theme"><select className="input" value={config.manual_theme || ''} onChange={e => setConfig({ ...config, manual_theme: e.target.value })}>{config.themes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field><p className="text-xs text-ops-mute">Manual mode overrides the schedule and enabled switch until you return to Automatic or Off.</p></>}
      <div className="flex flex-wrap gap-3"><button className="btn-primary" disabled={busy} onClick={() => persist(config)}>{busy ? 'Saving…' : 'Save seasonal settings'}</button><button className="btn-ghost" disabled={busy} onClick={() => persist({ ...saved, mode: 'off' })}>Restore default now</button></div>
    </div>
    <nav aria-label="Choose a holiday" className="flex gap-2 overflow-x-auto pb-2">{config.themes.map(t => <button key={t.id} aria-pressed={selected === t.id} className={`btn shrink-0 ${selected === t.id ? 'bg-ops-accent text-ops-on-accent' : 'bg-ops-raised'}`} onClick={() => { setSelected(t.id); setPreview(null); setNotice('') }}>{t.name}</button>)}</nav>
    <form className="card space-y-5" onSubmit={e => { e.preventDefault(); persist(config) }}>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-bold">{theme.name}</h2><button type="button" className="btn-ghost" onClick={() => setPreview(preview ? null : structuredClone(theme))}>{preview ? 'End preview' : 'Preview unsaved theme'}</button></div>
      {preview && <div className="season-preview-arena relative isolate overflow-hidden rounded-2xl border border-ops-line bg-ops-bg p-8 sm:p-10" aria-label="Seasonal visual preview" data-motion-owned>
        <div className="relative z-10 max-w-md"><div className="mb-5 flex items-center gap-3"><SeasonalLogo /><span className="font-display text-xl font-bold">OPSKe</span></div><p className="font-mono text-[10px] uppercase tracking-widest text-ops-mute">{preview.name} / private preview</p><h3 className="mt-3 text-2xl font-bold">One team. One mission.</h3><p className="mt-3 text-sm leading-relaxed text-ops-ink2">{preview.greeting}</p></div>
      </div>}
      <p className="text-sm text-ops-mute">Previews are visible only in your browser. Save to publish. Visitors refresh their seasonal settings within one minute.</p>
      <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={theme.enabled} onChange={e => change('enabled', e.target.checked)} />Enable automatic activation</label>
      <Field label="Holiday greeting"><textarea className="input" rows="2" required maxLength="220" value={theme.greeting} onChange={e => change('greeting', e.target.value)} /></Field>
      <div className="flex flex-wrap gap-4"><div className="min-w-0 flex-1"><Field label="Start date (EAT)"><input className="input" type="date" required={theme.enabled} value={theme.start || ''} onChange={e => change('start', e.target.value || null)} /></Field></div><div className="min-w-0 flex-1"><Field label="End date (EAT)"><input className="input" type="date" required={theme.enabled} value={theme.end || ''} onChange={e => change('end', e.target.value || null)} /></Field></div></div>
      <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={theme.annual} onChange={e => change('annual', e.target.checked)} />Repeat annually using month and day</label>
      {theme.annual && <p className="text-xs text-ops-mute">Annual schedules use month and day. An end date earlier in the calendar wraps into the next year.</p>}
      {['easter', 'ramadan', 'eid'].includes(theme.id) && <p className="text-sm text-ops-mute">Set confirmed local dates for each year. Keep annual repetition off for movable religious holidays.</p>}
      <div className="flex flex-wrap gap-5"><Field label="Priority (higher wins overlaps)"><input className="input" type="number" min="0" max="100" value={theme.priority} required onChange={e => change('priority', Number(e.target.value))} /></Field><Field label={`Animation intensity · ${Math.round(theme.intensity * 100)}%`}><input className="w-full accent-ops-accent" type="range" min="0" max="1" step="0.1" value={theme.intensity} onChange={e => change('intensity', Number(e.target.value))} /></Field></div>
      <fieldset><legend className="label">Seasonal accent colours</legend><div className="flex flex-wrap gap-4">{theme.colours.map((c, i) => <label key={i} className="flex items-center gap-2 text-xs"><span>Accent {i + 1}</span><input type="color" aria-label={`Accent ${i + 1}`} value={c} onChange={e => change('colours', theme.colours.map((v, j) => i === j ? e.target.value : v))} /></label>)}</div><p className="mt-2 text-xs text-ops-mute">Decorative accents preserve the website’s text and button contrast.</p></fieldset>
      <fieldset className="space-y-3"><legend className="label">Visual effects</legend>{Object.entries(effectLabels).map(([key, text]) => <label key={key} className="flex items-center gap-3 text-sm"><input type="checkbox" checked={theme.effects[key]} onChange={e => change('effects', { ...theme.effects, [key]: e.target.checked })} />{text}</label>)}</fieldset>
      <div className="flex flex-wrap gap-5">{[['logo', 'Seasonal logo'], ['background', 'Seasonal background']].map(([key, title]) => <div key={key} className="min-w-0 flex-1 space-y-3"><Field label={`${title} · PNG / JPEG / WebP, up to 5 MB`}><input className="input" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e => { upload(key, e.target.files?.[0]); e.target.value = '' }} /></Field>{theme[key] && <><img src={theme[key]} alt={`${title} preview`} className="h-20 max-w-full rounded-lg object-contain" /><button type="button" className="link text-xs" onClick={() => change(key, null)}>Remove {key}</button></>}</div>)}</div>
      <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save all seasonal settings'}</button>
    </form>
  </section>
}
