import test from 'node:test'
import assert from 'node:assert/strict'
import { api, ApiError } from '../src/lib/api.js'
const values = new Map()
globalThis.localStorage = { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,v), removeItem: k => values.delete(k) }
function respond(body, status=200, headers={}) { globalThis.fetch = async () => new Response(body,{status,headers}) }
test('plain-text 429 gives a readable message and preserves status',async()=>{
  respond('Too Many Requests',429,{'Retry-After':'60'})
  await assert.rejects(api.login('test@example.com','test-password'), e=>e instanceof ApiError && e.status===429 && e.message.includes('60 seconds'))
  assert.equal(values.has('ops_token'),false)
})
test('proxy rate-limit text with 200 status is handled',async()=>{
  respond('Too Many Requests ',200)
  await assert.rejects(api.login('x','y'),e=>e.status===429)
})
test('HTML server errors do not trigger JSON parse exceptions',async()=>{
  respond('<html>Unavailable</html>',503)
  await assert.rejects(api.get('/api/results'),e=>e instanceof ApiError && e.status===503 && !e.message.includes('<html>'))
})
test('JSON auth error message is preserved',async()=>{
  respond(JSON.stringify({detail:'Invalid credentials'}),401)
  await assert.rejects(api.login('x','y'),e=>e.status===401 && e.message==='Invalid credentials')
})
test('malformed successful login is rejected without storing a token',async()=>{
  respond('{}')
  await assert.rejects(api.login('x','y'),e=>e instanceof ApiError && e.message.includes('login token'))
  assert.equal(values.has('ops_token'),false)
})
test('successful login stores token',async()=>{
  respond(JSON.stringify({access_token:'test-token'}))
  await api.login('x','y')
  assert.equal(values.get('ops_token'),'test-token')
})


test('a successful JSON null represents an empty featured clip or scrim', async () => {
  respond('null', 200, { 'Content-Type': 'application/json' })
  assert.equal(await api.get('/api/community/clip'), null)
  assert.equal(await api.get('/api/announcements/next-scrim'), null)
})
test('unexpected text on a successful response still reports an API error', async () => {
  respond('<html>Unexpected page</html>')
  await assert.rejects(api.get('/api/community/clip'), e => e instanceof ApiError && /unexpected response/.test(e.message))
})
