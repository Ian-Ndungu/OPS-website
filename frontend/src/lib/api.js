import { trackStartup } from './startup.js'

const TOKEN_KEY = 'ops_token'

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY))

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

async function readResponse(res) {
  const text = await res.text()
  let data = null
  let invalidJson = false
  if (text.trim()) {
    try { data = JSON.parse(text) } catch { invalidJson = true }
  }
  if (res.status === 429 || /^too many requests\b/i.test(text.trim())) {
    const retry = res.headers.get('Retry-After')
    const seconds = retry && /^\d+$/.test(retry) ? Number(retry) : null
    const wait = seconds ? `Please wait ${seconds} seconds before trying again.` : 'Please wait a few minutes before trying again.'
    throw new ApiError(`Too many requests. ${wait}`, 429)
  }
  if (!res.ok) {
    const detail = data?.detail
    const message = Array.isArray(detail) ? detail.map((d) => d.msg).join('; ')
      : typeof detail === 'string' ? detail : `Request failed (${res.status}). Please try again later.`
    throw new ApiError(message, res.status)
  }
  if (invalidJson) {
    throw new ApiError('The server returned an unexpected response. Please try again later.', res.status)
  }
  return data
}

async function request(method, path, body, isForm = false) {
  const headers = {}
  const t = getToken()
  if (t) headers.Authorization = `Bearer ${t}`
  if (body && !isForm) headers['Content-Type'] = 'application/json'
  const send = async () => {
    const res = await fetch(path, { method, headers, body: body ? (isForm ? body : JSON.stringify(body)) : undefined })
    return readResponse(res)
  }
  return method === 'GET' ? trackStartup(send) : send()
}

export const api = {
  get: (p) => request('GET', p),
  delete: (p) => request('DELETE', p),
  post: (p, b = {}) => request('POST', p, b),
  put: (p, b) => request('PUT', p, b),
  patch: (p, b) => request('PATCH', p, b),
  form: (p, fd) => request('POST', p, fd, true),
  async login(email, password) {
    const body = new URLSearchParams({ username: email, password })
    const res = await fetch('/api/auth/login', { method: 'POST', body })
    const data = await readResponse(res)
    if (typeof data?.access_token !== 'string' || !data.access_token) {
      throw new ApiError('The server did not return a login token. Please try again later.', res.status)
    }
    setToken(data.access_token)
  },
}

export const kes = (n) => `KSh ${Number(n || 0).toLocaleString('en-KE')}`
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
export const label = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

export const STAFF = ['moderator', 'content_admin', 'results_admin', 'clan_verifier', 'finance_admin', 'super_admin']
