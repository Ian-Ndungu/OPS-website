import { useEffect, useRef } from 'react'
import { advanceBallistic } from '../../lib/seasonalPhysics.js'

// One bounded canvas. Motion stays outside React's render cycle.
export default function ParticleField({ theme, fireworks, viewport = false }) {
  const ref = useRef(null)
  useEffect(() => {
    const burstsEnabled = fireworks && theme.id === 'new-year' && theme.effects.fireworks
    if ((!theme.effects.particles && !burstsEnabled) || theme.intensity === 0) return
    const canvas = ref.current, ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return
    const small = matchMedia('(max-width: 640px)').matches
    const low = small || (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 8) <= 4 || navigator.connection?.saveData
    const snow = theme.id === 'christmas', petals = theme.id === 'valentine'
    const embers = theme.id === 'halloween', national = ['madaraka', 'mashujaa', 'jamhuri'].includes(theme.id)
    const stars = ['ramadan', 'eid'].includes(theme.id)
    const count = Math.round((national ? (low ? 14 : 30) : (low ? 34 : 78)) * (.35 + theme.intensity * .65))
    let width = 1, height = 1, frame, last = 0, nextRocket = .15, elapsed = 0, poorFrames = 0, density = 1
    let particles = [], sparks = [], rockets = [], smoke = [], scroll = 0, inView = true
    const flightPhysics = { gravity: 190 }
    const sparkPhysics = { gravity: 48, drag: .58, wind: 0 }
    const sprite = (colour, soft = false) => {
      const image = document.createElement('canvas'); image.width = image.height = 64
      const paint = image.getContext('2d')
      const gradient = paint.createRadialGradient(32, 32, 0, 32, 32, 32)
      gradient.addColorStop(0, colour); gradient.addColorStop(soft ? .18 : .06, colour)
      gradient.addColorStop(1, 'transparent')
      paint.fillStyle = gradient; paint.fillRect(0, 0, 64, 64)
      return image
    }
    const haze = sprite('#b6bcc5', true)
    const glows = theme.colours.map(colour => sprite(colour))
    const flake = sprite('#f0f6f4')
    const trail = (body, time, duration) => {
      body.trail.push({ x: body.x, y: body.y, time })
      while (body.trail.length > 1 && body.trail[0].time < time - duration) body.trail.shift()
    }
    const particle = () => ({ x: Math.random() * width, y: Math.random() * height, z: .35 + Math.random() * .65,
      phase: Math.random() * Math.PI * 2, spin: .3 + Math.random() * .7, colour: national ? (theme.id === 'mashujaa' ? '#b5a991' : theme.id === 'madaraka' ? '#d3c7ad' : '#b8c5be') : theme.colours[Math.floor(Math.random() * theme.colours.length)] })
    const resize = () => {
      const rect = canvas.getBoundingClientRect(); width = Math.max(1, rect.width); height = Math.max(1, rect.height)
      const dpr = Math.min(devicePixelRatio || 1, low ? 1.25 : 1.75)
      canvas.width = width * dpr; canvas.height = height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      particles = Array.from({ length: count }, particle); sparks = []; rockets = []; smoke = []; nextRocket = elapsed + .15
    }
    const observer = new ResizeObserver(resize); observer.observe(canvas); resize()
    const onScroll = () => { scroll = small ? 0 : Math.min(window.scrollY, height) * .035 }
    window.addEventListener('scroll', onScroll, { passive: true })
    const burst = rocket => {
      const n = Math.round((low ? 42 : 84) * density)
      const speed = Math.min(width * (viewport ? .19 : .24), height * .4, 190)
      const colourIndex = Math.floor(Math.random() * theme.colours.length)
      // Project a spherical shell: foreshortened inner sparks and a fuller rim.
      for (let i = 0; i < n; i++) {
        const angle = i * 2.399963, depth = Math.random() * 2 - 1
        const radial = Math.sqrt(1 - depth * depth) * speed * (.8 + Math.random() * .2)
        const lifetime = 1.7 + Math.random() * 1.2
        const index = i % 5 === 0 ? 1 : colourIndex
        sparks.push({ x: rocket.x, y: rocket.y, vx: Math.cos(angle) * radial + rocket.vx * .2,
          vy: Math.sin(angle) * radial, life: lifetime, maxLife: lifetime,
          size: .65 + (depth + 1) * .45, phase: Math.random() * 6,
          colour: theme.colours[index], glow: glows[index], trail: [] })
      }
      smoke.push({ x: rocket.x, y: rocket.y, radius: 10, life: 4, maxLife: 4 })
    }
    const draw = time => {
      const gap = last ? time - last : 16.7
      const dt = Math.min(gap / 1000, .05); last = time; elapsed += dt
      if (gap > 35 && ++poorFrames > 50) { density = .5; sparks = sparks.slice(0, 64) }
      ctx.clearRect(0, 0, width, height)
      if (theme.effects.particles) particles.slice(0, Math.ceil(count * density)).forEach(p => {
        const gust = Math.sin(elapsed * .23) * 11 + Math.sin(elapsed * .61 + p.phase) * 5
        p.y += (snow ? 20 + 32 * p.z : petals ? 22 : national ? (theme.id === 'mashujaa' ? -3 : -6) : embers ? -31 : -15) * p.z * dt
        p.x += (gust * (snow ? p.z : .3) + Math.sin(elapsed * .6 + p.phase) * (petals ? 17 : 5)) * dt
        if (p.y > height + 12) p.y = -12
        if (p.y < -12) p.y = height + 12
        if (p.x < -12) p.x = width + 12
        if (p.x > width + 12) p.x = -12
        const twinkle = .7 + .3 * Math.sin(elapsed * (embers ? 3 : 1.8) + p.phase)
        ctx.globalAlpha = (national ? .35 : snow ? .85 : .72) * p.z * (national ? .85 : twinkle)
        ctx.fillStyle = snow ? '#edf5f3' : p.colour
        const y = (p.y + scroll * p.z + height) % height
        ctx.save(); ctx.translate(p.x, y)
        const size = (snow ? 3.6 : petals ? 5.8 : national ? 1.5 : 2.8) * p.z
        if (petals) {
          ctx.rotate(p.phase + elapsed * .35 * p.spin)
          ctx.scale(.3 + Math.abs(Math.cos(elapsed * .8 * p.spin + p.phase)) * .7, 1)
          ctx.beginPath(); ctx.moveTo(-size, 0); ctx.bezierCurveTo(-size, -size, size, -size, size, 0)
          ctx.bezierCurveTo(size * .5, size * .8, -size * .5, size * .8, -size, 0); ctx.fill()
        } else if (national) {
          ctx.beginPath(); ctx.arc(0, 0, size, 0, Math.PI * 2); ctx.fill()
          if (p.z > .85) { ctx.globalAlpha *= .12; ctx.drawImage(flake, -size * 4, -size * 4, size * 8, size * 8) }
        } else if (stars || (theme.id === 'new-year' && p.phase > 4)) {
          ctx.rotate(p.phase + elapsed * .12)
          ctx.beginPath(); ctx.moveTo(0, -size * 1.6); ctx.lineTo(size * .25, -size * .25); ctx.lineTo(size * 1.6, 0)
          ctx.lineTo(size * .25, size * .25); ctx.lineTo(0, size * 1.6); ctx.lineTo(-size * .25, size * .25)
          ctx.lineTo(-size * 1.6, 0); ctx.lineTo(-size * .25, -size * .25); ctx.closePath(); ctx.fill()
        } else if (snow && p.z > .65) {
          ctx.drawImage(flake, -size * 2, -size * 2, size * 4, size * 4)
          ctx.globalAlpha *= .65
          ctx.beginPath(); ctx.arc(0, 0, size * .5, 0, Math.PI * 2); ctx.fill()
        } else {
          ctx.beginPath(); ctx.ellipse(0, 0, embers ? size * .6 : size, embers ? size * 1.8 : size, 0, 0, Math.PI * 2); ctx.fill()
          if (!snow && p.z > .8) { ctx.globalAlpha *= .15; ctx.beginPath(); ctx.arc(0, 0, size * 3.5, 0, Math.PI * 2); ctx.fill() }
        }
        ctx.restore()
      })
      if (burstsEnabled && elapsed > nextRocket) {
        const side = Math.random() > .5
        const x = viewport ? width * (side ? .78 + Math.random() * .13 : .09 + Math.random() * .13) : width * (.57 + Math.random() * .25)
        const start = height * 1.04, target = height * (.13 + Math.random() * .22)
        rockets.push({ x, y: start, vx: (Math.random() - .5) * 13,
          vy: -Math.sqrt(2 * flightPhysics.gravity * (start - target)), trail: [] })
        nextRocket = elapsed + 2.2 + (1 - theme.intensity) * 2.2 + Math.random() * .6
      }
      smoke = smoke.filter(p => p.life > 0)
      smoke.forEach(p => {
        p.life -= dt; p.x += dt * 7; p.y -= dt * 4; p.radius += dt * 14
        const age = p.maxLife - p.life
        ctx.globalAlpha = Math.min(age * .14, .1) * Math.max(0, p.life / p.maxLife)
        ctx.drawImage(haze, p.x - p.radius, p.y - p.radius * .7, p.radius * 2, p.radius * 1.4)
      })
      rockets = rockets.filter(rocket => {
        trail(rocket, elapsed, .2)
        advanceBallistic(rocket, dt, flightPhysics)
        for (let i = 1; i < rocket.trail.length; i++) {
          const point = rocket.trail[i], previous = rocket.trail[i - 1]
          ctx.strokeStyle = theme.colours[0]; ctx.lineWidth = 1.4
          ctx.globalAlpha = Math.min(1, (i / rocket.trail.length) * .7)
          ctx.beginPath(); ctx.moveTo(previous.x, previous.y); ctx.lineTo(point.x, point.y); ctx.stroke()
        }
        ctx.globalAlpha = .22; ctx.drawImage(glows[0], rocket.x - 8, rocket.y - 8, 16, 16)
        ctx.globalAlpha = .9; ctx.fillStyle = '#fff0ce'; ctx.beginPath(); ctx.arc(rocket.x, rocket.y, 1.4, 0, Math.PI * 2); ctx.fill()
        if (rocket.vy >= -18) { burst(rocket); return false }
        return true
      })
      sparkPhysics.wind = Math.sin(elapsed * .35) * 4
      sparks = sparks.filter(p => p.life > 0)
      sparks.forEach(p => {
        trail(p, elapsed, low ? .075 : .12)
        p.life -= dt; advanceBallistic(p, dt, sparkPhysics)
        const remaining = Math.max(0, p.life / p.maxLife), age = p.maxLife - p.life
        const cooling = Math.min(1, remaining * 2)
        // The hot core cools into a fine, gently shimmering falling cinder.
        ctx.globalAlpha = cooling * (.85 + Math.sin(age * 15 + p.phase) * .15)
        ctx.strokeStyle = p.colour; ctx.lineWidth = Math.max(.45, p.size * remaining)
        ctx.beginPath(); p.trail.forEach((point, i) => i ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)); ctx.lineTo(p.x, p.y); ctx.stroke()
        ctx.fillStyle = age < .16 ? '#fff4df' : p.colour
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (.45 + remaining * .55), 0, Math.PI * 2); ctx.fill()
        if (age < .8 && p.size > 1) { ctx.globalAlpha = cooling * .16; ctx.drawImage(p.glow, p.x - 5, p.y - 5, 10, 10) }
      })
      ctx.globalAlpha = 1; frame = requestAnimationFrame(draw)
    }
    const visibility = () => {
      cancelAnimationFrame(frame); last = 0
      if (!document.hidden && inView) frame = requestAnimationFrame(draw)
    }
    const intersection = new IntersectionObserver(entries => { inView = entries[0].isIntersecting; visibility() })
    intersection.observe(canvas)
    document.addEventListener('visibilitychange', visibility); visibility()
    return () => { cancelAnimationFrame(frame); observer.disconnect(); intersection.disconnect(); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('scroll', onScroll) }
  }, [theme, fireworks, viewport])
  return <canvas ref={ref} className="season-particles" />
}
