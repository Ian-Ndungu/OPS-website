import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceBallistic, sampleCloth, candleLight, distantLightning, sampleBatFlight } from '../src/lib/seasonalPhysics.js'

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} differs from ${b}`)

test('firework ascent reaches a slowing apex, then falls under gravity', () => {
  const rocket = { x: 20, y: 500, vx: 4, vy: -200 }
  advanceBallistic(rocket, 1, { gravity: 200 })
  close(rocket.y, 400); close(rocket.vy, 0)
  advanceBallistic(rocket, 1, { gravity: 200 })
  close(rocket.y, 500); close(rocket.vy, 200)
})

test('spark trajectories agree at 30, 60 and 120 frames per second', () => {
  const simulate = fps => {
    const p = { x: 15, y: 30, vx: 130, vy: -90 }
    for (let i = 0; i < fps * 2; i++) advanceBallistic(p, 1 / fps, { gravity: 48, drag: .58, wind: 4 })
    return p
  }
  const baseline = simulate(30)
  for (const fps of [60, 120]) for (const key of ['x', 'y', 'vx', 'vy']) close(baseline[key], simulate(fps)[key])
  assert.ok(baseline.vx < 130 && baseline.vy > -90)
})

test('paused time does not advance a scene', () => {
  const p = { x: 1, y: 2, vx: 3, vy: 4 }
  advanceBallistic(p, 0, { gravity: 100, drag: .5 })
  assert.deepEqual(p, { x: 1, y: 2, vx: 3, vy: 4 })
})


test('flag hoist stays anchored while its free edge responds to wind', () => {
  for (const time of [0, .5, 3, 10, 42]) {
    const anchor = sampleCloth(0, time)
    close(anchor.y, 0); close(anchor.z, 0)
    assert.ok(Math.abs(sampleCloth(.1, time).y) < .2)
  }
  assert.notDeepEqual(sampleCloth(1, 0), sampleCloth(1, 3))
})

test('fabric remains bounded and never folds the printed texture backwards', () => {
  for (let time = 0; time < 25; time += .25) {
    let previous = -1
    for (let i = 0; i <= 64; i++) {
      const u = i / 64, fold = sampleCloth(u, time, 1)
      assert.ok(Math.abs(fold.y) < 14 && Math.abs(fold.z) < 15)
      const x = u * 282 + fold.z * .35
      assert.ok(x > previous); previous = x
    }
  }
})


test('pumpkin candles flicker independently within a gentle luminance range', () => {
  let differences = 0
  for (let t = 0; t < 60; t += .05) {
    const a = candleLight(t, .8), b = candleLight(t, 4.3)
    assert.ok(a >= .53 && a <= .93 && b >= .53 && b <= .93)
    if (Math.abs(a - b) > .03) differences++
  }
  assert.ok(differences > 500)
})

test('distant lightning is bounded, slow and absent between occasional pulses', () => {
  assert.equal(distantLightning(0), 0)
  assert.equal(distantLightning(12), 0)
  assert.equal(distantLightning(20), 0)
  let active = 0
  for (let t = 0; t < 47; t += .02) {
    const intensity = distantLightning(t)
    assert.ok(intensity >= 0 && intensity <= .085)
    assert.ok(Math.abs(distantLightning(t + .02) - intensity) < .003)
    if (intensity > 0) active++
  }
  assert.ok(active > 100 && active < 125)
})

test('bat paths enter and leave offscreen and follow a bounded curved flight', () => {
  const bat = { x0: -45, x1: 1000, y0: 80, y1: 140, controlY: 35, phase: 1.2, sway: 15 }
  assert.deepEqual(sampleBatFlight(bat, 0), { x: -45, y: 80 })
  close(sampleBatFlight(bat, 1).x, 1000); close(sampleBatFlight(bat, 1).y, 140)
  let previous = -46
  for (let p = 0; p <= 1; p += .01) {
    const point = sampleBatFlight(bat, p)
    assert.ok(point.x > previous && point.y > 20 && point.y < 156)
    previous = point.x
  }
})
