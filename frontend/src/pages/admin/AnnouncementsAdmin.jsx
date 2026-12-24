import { useState } from 'react'
import { api, fmtDate } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { Badge, ErrorBox, Field, Modal, Spinner, Table, useAction, useAsync, useToast } from '../../components/ui'
import RichTextEditor from '../../components/RichTextEditor'

const eatInput = (value) => value ? new Date(new Date(value).getTime() + 3 * 3600000).toISOString().slice(0, 16) : ''
const blank = () => ({ scrim_at: '', scrim_mode: '', scrim_signup_open: '', scrim_deadline: '', scrim_capacity: '', title: '', category: 'General', summary: '', content_html: '', image_path: null, pinned: false, featured: false, email_notify: false, target: { audience: 'everyone', divisions: [], cohort_ids: [] } })

export default function AnnouncementsAdmin() {
  const [status, setStatus] = useState('')
  const list = useAsync(() => api.get(`/api/admin/announcements${status ? `?status=${status}` : ''}`), [status])
  const cats = useAsync(() => api.get('/api/announcements/categories'))
  const cohorts = useAsync(() => api.get('/api/mythic/admin/cohorts').catch(() => []))
  const { hasRole } = useAuth()
  const [toast, node] = useToast()
  const act = useAction(list.reload, toast)
  const [form, setForm] = useState(null)
  const [when, setWhen] = useState('')
  const [uploading, setUploading] = useState(false)
  const moderator = hasRole('moderator') && !hasRole('super_admin')
  const categories = moderator ? ['Scrims', 'Tournament Updates'] : cats.data
  const finance = hasRole('finance_admin')

  const edit = (a) => setForm({ ...blank(), scrim_at: eatInput(a.scrim?.at), scrim_mode: a.scrim?.mode || '', scrim_deadline: eatInput(a.scrim_signup?.deadline), scrim_capacity: a.scrim_signup?.capacity ?? '', scrim_signup_open: a.scrim?.signup_open == null ? '' : String(a.scrim.signup_open), id: a.id, title: a.title, category: a.category, summary: a.summary, content_html: a.content_html, image_path: a.image_path ?? undefined, pinned: a.pinned, featured: a.featured, email_notify: false, target: a.target || blank().target })
  const payload = () => {
    const { scrim_deadline, scrim_capacity, ...values } = form
    return ({ ...values,
      ...(form.category === 'Scrims' && scrim_deadline && scrim_capacity ? {
        scrim_signup: { deadline: `${scrim_deadline}:00+03:00`, capacity: Number(scrim_capacity) },
      } : {}), scrim_at: form.scrim_at ? `${form.scrim_at}:00+03:00` : null, scrim_mode: form.scrim_mode.trim() || null, scrim_signup_open: form.scrim_signup_open ? form.scrim_signup_open === 'true' : null, target: { audience: form.target.audience, divisions: form.target.divisions, cohort_ids: form.target.cohort_ids } })
  }
  const save = async (publish) => {
    if (uploading) return
    if (form.category === 'Scrims' && (form.scrim_signup_open === 'true' || form.scrim_deadline || form.scrim_capacity)) {
      if (!form.scrim_at || !form.scrim_deadline || !form.scrim_capacity) {
        toast('Set the scrim start, registration deadline and available slots.', true)
        return
      }
      if (form.scrim_deadline > form.scrim_at) {
        toast('Registration must close by the scrim start time.', true)
        return
      }
      const capacity = Number(form.scrim_capacity)
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100) {
        toast('Enter a whole number of slots between 1 and 100.', true)
        return
      }
    }
    await act(async () => {
      let id = form.id
      if (id) { const { id: _i, ...patch } = payload(); await api.patch(`/api/admin/announcements/${id}`, patch) }
      else id = (await api.post('/api/admin/announcements', payload())).id
      if (publish === 'now') await api.post(`/api/admin/announcements/${id}/publish`, {})
      if (publish === 'schedule') await api.post(`/api/admin/announcements/${id}/publish`, { publish_at: new Date(when).toISOString() })
      setForm(null)
    }, publish ? 'Saved & publishing handled' : 'Draft saved')
  }
  const upload = async (file) => {
    if (file.size > 5 * 1024 * 1024) throw new Error('Image must be 5 MB or smaller')
    setUploading(true)
    try {
      const fd = new FormData(); fd.append('file', file)
      const result = await api.form('/api/admin/announcements/upload', fd)
      setForm((f) => f ? { ...f, image_path: result.path } : f)
    } finally { setUploading(false) }
  }
  const setT = (k, v) => setForm({ ...form, target: { ...form.target, [k]: v } })

  return (
    <div className="space-y-6">
      {node}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold text-white">Announcements</h1>
        <button className="btn-primary" onClick={() => setForm({ ...blank(), category: moderator ? 'Scrims' : 'General' })}>New announcement</button>
      </div>
      <select className="input max-w-xs" value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All</option>{['draft', 'scheduled', 'published', 'archived'].map((s) => <option key={s}>{s}</option>)}
      </select>
      {list.loading && <Spinner />}<ErrorBox message={list.error} />
      <Table head={['Title', 'Category', 'Audience', 'Status', 'Date', '']}>
        {list.data?.map((a) => (
          <tr key={a.id}>
            <td className="px-4 py-3 font-semibold">{a.pinned && 'Pinned: '}{a.title}</td><td className="px-4 py-3">{a.category}</td>
            <td className="px-4 py-3 text-xs">{a.target?.audience}</td>
            <td className="px-4 py-3"><Badge status={a.status}>{a.status}</Badge></td>
            <td className="px-4 py-3 text-xs">{fmtDate(a.publish_at || a.published_at)}</td>
            <td className="space-x-1 px-4 py-3">
              {a.status !== 'archived' && <button className="btn-ghost" onClick={() => edit(a)}>Edit</button>}
              {['draft', 'scheduled'].includes(a.status) && <button className="btn-primary" onClick={() => act(() => api.post(`/api/admin/announcements/${a.id}/publish`, {}), 'Published')}>Publish</button>}
              {a.status === 'published' && <button className="btn-ghost" onClick={() => act(() => api.post(`/api/admin/announcements/${a.id}/unpublish`), 'Unpublished')}>Unpublish</button>}
              {a.status !== 'archived' && <button className="btn-danger" onClick={() => act(() => api.post(`/api/admin/announcements/${a.id}/archive`), 'Archived')}>Archive</button>}
            </td>
          </tr>
        ))}
      </Table>

      {form && (
        <Modal title={form.id ? 'Edit announcement' : 'New announcement'} onClose={() => setForm(null)}>
          <div className="space-y-3">
            <Field label="Title"><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Category"><select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{categories?.map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field label="Featured image (up to 5 MB)"><input disabled={uploading} className="input" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => e.target.files[0] && upload(e.target.files[0]).catch((x) => toast(x.message, true))} /></Field>
            </div>
            {form.category === 'Scrims' && <fieldset className="rounded-2xl border border-ops-line p-4">
              <legend className="px-2 text-sm font-semibold">Scrim schedule</legend>
              <p className="mb-3 text-sm text-ops-mute">A future start time on a public, published post makes it eligible for the homepage.</p>
              <div className="flex flex-col gap-3">
                <Field label="Scrim start (Nairobi time / EAT)"><input className="input" type="datetime-local" value={form.scrim_at} onChange={(event) => setForm({ ...form, scrim_at: event.target.value })} /></Field>
                <Field label="Game / mode"><input className="input" maxLength={80} placeholder="e.g. CODM · Battle Royale" value={form.scrim_mode} onChange={(event) => setForm({ ...form, scrim_mode: event.target.value })} /></Field>
                <Field label="Registration deadline (Nairobi time / EAT)"><input className="input" type="datetime-local" max={form.scrim_at || undefined} value={form.scrim_deadline} onChange={(event) => setForm({ ...form, scrim_deadline: event.target.value })} /></Field>
                <Field label="Available slots"><input className="input" type="number" min={1} max={100} step={1} value={form.scrim_capacity} onChange={(event) => setForm({ ...form, scrim_capacity: event.target.value })} /></Field>
                <p className="text-sm text-ops-mute">Each confirmed individual or squad uses one slot.</p>
                <Field label="Sign-up status"><select className="input" value={form.scrim_signup_open} onChange={(event) => setForm({ ...form, scrim_signup_open: event.target.value })}><option value="">See announcement</option><option value="true">Open</option><option value="false">Closed</option></select></Field>
              </div>
            </fieldset>}
            {uploading && <p role="status" className="text-sm text-ops-mute">Uploading image… Wait before saving.</p>}
            {form.image_path && <img src={`/uploads/${form.image_path}`} alt="Featured image preview" className="max-h-64 w-full rounded-2xl object-contain" />}
            <Field label="Short description (max 400)"><textarea className="input" rows={2} maxLength={400} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></Field>
            <div><span className="label">Content</span><RichTextEditor value={form.content_html} onChange={(v) => setForm((f) => ({ ...f, content_html: v }))} /></div>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} /> Pin</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} /> Featured</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.email_notify} onChange={(e) => setForm({ ...form, email_notify: e.target.checked })} /> Also email recipients</label>
            </div>
            <Field label="Audience">
              <select className="input" value={form.target.audience} onChange={(e) => setT('audience', e.target.value)}>
                <option value="everyone">Everyone</option><option value="verified">Verified OPS members</option><option value="divisions">Specific game divisions</option>
                {finance && <><option value="mythic">Mythic Circle members</option><option value="cohorts">Specific cohorts</option></>}
              </select>
            </Field>
            {!finance && <p className="text-xs text-ops-mute">Mythic Circle and cohort notices can only be sent by finance administrators.</p>}
            {form.target.audience === 'divisions' && <Field label="Divisions (comma separated)"><input className="input" value={form.target.divisions.join(', ')} onChange={(e) => setT('divisions', e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} /></Field>}
            {form.target.audience === 'cohorts' && (
              <Field label="Cohorts"><select multiple className="input h-24" value={form.target.cohort_ids.map(String)} onChange={(e) => setT('cohort_ids', [...e.target.selectedOptions].map((o) => Number(o.value)))}>
                {cohorts.data?.map((c) => <option key={c.cohort_id} value={c.cohort_id}>{c.name}</option>)}</select></Field>
            )}
            <Field label="Schedule (optional)"><input className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
            <div className="flex flex-wrap gap-2">
              <button disabled={uploading} className="btn-ghost" onClick={() => save(null)}>Save draft</button>
              <button disabled={uploading} className="btn-primary" onClick={() => save('now')}>Publish now</button>
              <button className="btn-ghost" disabled={uploading || !when} onClick={() => save('schedule')}>Schedule</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
