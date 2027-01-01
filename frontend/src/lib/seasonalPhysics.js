// Exact linear-drag integration keeps trajectories stable across frame rates.
export function advanceBallistic(body, dt, { gravity = 0, drag = 0, wind = 0 } = {}) {
  if (dt <= 0) return
  if (drag === 0) {
    body.x += body.vx * dt
    body.y += body.vy * dt + gravity * dt * dt / 2
    body.vy += gravity * dt
    return
  }
  const decay = Math.exp(-drag * dt)
  const distance = -Math.expm1(-drag * dt) / drag
  const terminal = gravity / drag
  body.x += wind * dt + (body.vx - wind) * distance
  body.y += terminal * dt + (body.vy - terminal) * distance
  body.vx = wind + (body.vx - wind) * decay
  body.vy = terminal + (body.vy - terminal) * decay
}

// A tensioned hoist and two travelling folds, rather than scaling the whole flag.
export function sampleCloth(u, time, strength = .5) {
  const envelope = u * u * (.82 + .18 * u)
  const gust = .72 + .16 * Math.sin(time * .37) + .12 * Math.sin(time * .71 + 1.2)
  const phase = u * 8.2 - time * 1.45
  const amplitude = (.65 + strength * .35) * gust
  const fold = Math.sin(phase) + .27 * Math.sin(u * 15.6 - time * 2.1 + .6)
  return {
    y: envelope * (fold * 7 * amplitude + u * 4.5),
    z: envelope * (Math.cos(phase) * 12 + Math.cos(u * 15.6 - time * 2.1 + .6) * 2.5) * amplitude,
  }
}
