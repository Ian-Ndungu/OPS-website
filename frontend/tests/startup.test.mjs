import test from 'node:test'
import assert from 'node:assert/strict'

test('startup tracks concurrent requests and finishes without a simulated percentage', async () => {
  const { startup, trackStartup } = await import('../src/lib/startup.js?success')
  let resolve
  const waiting = trackStartup(() => new Promise(done => { resolve = done }))
  assert.equal(startup.getSnapshot().pending, 1)
  await trackStartup(async () => 'ready')
  assert.equal(startup.getSnapshot().pending, 1)
  resolve()
  await waiting
  assert.deepEqual(startup.getSnapshot(), { pending: 0, completed: 2, failed: false })
  startup.finish()
  await trackStartup(async () => 'internal navigation')
  assert.equal(startup.getSnapshot().completed, 2)
})

test('unavailable clan services trigger retry feedback', async () => {
  const { startup, trackStartup } = await import('../src/lib/startup.js?failed')
  await assert.rejects(trackStartup(async () => { throw Object.assign(new Error('Unavailable'), { status: 503 }) }))
  assert.deepEqual(startup.getSnapshot(), { pending: 0, completed: 1, failed: true })
})

test('an expired login does not lock guests behind the loader', async () => {
  const { startup, trackStartup } = await import('../src/lib/startup.js?guest')
  await assert.rejects(trackStartup(async () => { throw Object.assign(new Error('Sign in'), { status: 401 }) }))
  assert.equal(startup.getSnapshot().failed, false)
  assert.equal(startup.getSnapshot().pending, 0)
})
