import { useEffect, useRef } from 'react'

// One bounded canvas. Motion stays outside React's render cycle.
export default function ParticleField({ theme, fireworks }) {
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
    const count = Math.round((low ? 34 : 78) * (.35 + theme.intensity * .65))
    let width = 1, height = 1, frame, last = 0, nextRocket = .15, elapsed = 0, poorFrames = 0, density = 1
    let particles = [], sparks = [], rockets = [], rings = [], scroll = 0, inView = true
    const particle = () => ({ x: Math.random() * width, y: Math.random() * height, z: .35 + Math.random() * .65,
      phase: Math.random() * Math.PI * 2, colour: theme.colours[Math.floor(Math.random() * theme.colours.length)] })
    const resize = () => {
      const rect = canvas.getBoundingClientRect(); width = Math.max(1, rect.width); height = Math.max(1, rect.height)
      const dpr = Math.min(devicePixelRatio || 1, low ? 1.25 : 1.75)
      canvas.width = width * dpr; canvas.height = height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      particles = Array.from({ length: count }, particle); sparks = []; rockets = []; rings = []; nextRocket = elapsed + .15
    }
    const observer = new ResizeObserver(resize); observer.observe(canvas); resize()
    const onScroll = () => { scroll = small ? 0 : Math.min(window.scrollY, height) * .035 }
    window.addEventListener('scroll', onScroll, { passive: true })
    const burst = rocket => {
      const n = Math.round((low ? 34 : 64) * density)
      const radius = Math.min(width * .24, height * .38, 150)
      const colour = theme.colours[Math.floor(Math.random() * theme.colours.length)]
      for (let i = 0; i < n; i++) {
        const angle = i / n * Math.PI * 2 + Math.random() * .045
        const speed = radius * (.5 + Math.random() * .5)
        sparks.push({ x: rocket.x, y: rocket.target, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          life: 1, colour: i % 4 === 0 ? theme.colours[1] : colour, trail: [] })
      }
      rings.push({ x: rocket.x, y: rocket.target, radius: 2, life: 1, colour })
    }
    const draw = time => {
      const gap = last ? time - last : 16.7
      const dt = Math.min(gap / 1000, .05); last = time; elapsed += dt
      if (gap > 35 && ++poorFrames > 50) { density = .5; sparks = sparks.slice(0, 64) }
      ctx.clearRect(0, 0, width, height)
      if (theme.effects.particles) particles.slice(0, Math.ceil(count * density)).forEach(p => {
        p.y += (snow ? 29 : petals ? 19 : national ? -17 : embers ? -31 : -15) * p.z * dt
        p.x += Math.sin(elapsed * (snow ? .7 : .45) + p.phase) * (snow ? 22 : petals ? 18 : 9) * dt
        if (p.y > height + 12) p.y = -12
        if (p.y < -12) p.y = height + 12
        if (p.x < -12) p.x = width + 12
        if (p.x > width + 12) p.x = -12
        const twinkle = .7 + .3 * Math.sin(elapsed * (embers ? 3 : 1.8) + p.phase)
        ctx.globalAlpha = (snow ? .85 : .72) * p.z * twinkle
        ctx.fillStyle = snow ? '#edf5f3' : p.colour
        const y = (p.y + scroll * p.z + height) % height
        ctx.save(); ctx.translate(p.x, y)
        const size = (snow ? 3.6 : petals ? 5.8 : national ? 4.5 : 2.8) * p.z
        if (petals) {
          ctx.rotate(p.phase + elapsed * .35)
          ctx.beginPath(); ctx.moveTo(-size, 0); ctx.bezierCurveTo(-size, -size, size, -size, size, 0)
          ctx.bezierCurveTo(size * .5, size * .8, -size * .5, size * .8, -size, 0); ctx.fill()
        } else if (national) {
          ctx.rotate(Math.sin(elapsed + p.phase) * .65)
          ctx.fillRect(-size * .25, -size, size * .5, size * 2.3)
        } else if (stars || (theme.id === 'new-year' && p.phase > 4)) {
          ctx.rotate(p.phase + elapsed * .12)
          ctx.beginPath(); ctx.moveTo(0, -size * 1.6); ctx.lineTo(size * .25, -size * .25); ctx.lineTo(size * 1.6, 0)
          ctx.lineTo(size * .25, size * .25); ctx.lineTo(0, size * 1.6); ctx.lineTo(-size * .25, size * .25)
          ctx.lineTo(-size * 1.6, 0); ctx.lineTo(-size * .25, -size * .25); ctx.closePath(); ctx.fill()
        } else {
          ctx.beginPath(); ctx.ellipse(0, 0, embers ? size * .6 : size, embers ? size * 1.8 : size, 0, 0, Math.PI * 2); ctx.fill()
          if (!snow && p.z > .8) { ctx.globalAlpha *= .15; ctx.beginPath(); ctx.arc(0, 0, size * 3.5, 0, Math.PI * 2); ctx.fill() }
        }
        ctx.restore()
      })
      if (burstsEnabled && elapsed > nextRocket) {
        rockets.push({ x: width * (.57 + Math.random() * .31), y: height * .88, target: height * (.16 + Math.random() * .18), trail: [] })
        nextRocket = elapsed + 1.4 + (1 - theme.intensity) * 2.2
      }
      rockets = rockets.filter(r => {
        r.trail.push({ x: r.x, y: r.y }); if (r.trail.length > 14) r.trail.shift()
        r.y -= Math.max(120, height * .8) * dt
        ctx.strokeStyle = theme.colours[0]; ctx.lineWidth = 1.8; ctx.globalAlpha = .8
        ctx.beginPath(); r.trail.forEach((point, i) => i ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)); ctx.lineTo(r.x, r.y); ctx.stroke()
        ctx.fillStyle = '#fff0ce'; ctx.beginPath(); ctx.arc(r.x, r.y, 2, 0, Math.PI * 2); ctx.fill()
        if (r.y <= r.target) { burst(r); return false }
        return true
      })
      rings = rings.filter(r => r.life > 0)
      rings.forEach(r => {
        r.life -= dt * 1.3; r.radius += dt * 68
        ctx.strokeStyle = r.colour; ctx.lineWidth = 1; ctx.globalAlpha = Math.max(0, r.life) * .24
        ctx.beginPath(); ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2); ctx.stroke()
      })
      sparks = sparks.filter(p => p.life > 0)
      sparks.forEach(p => {
        p.trail.push({ x: p.x, y: p.y }); if (p.trail.length > (low ? 5 : 8)) p.trail.shift()
        p.life -= dt * .48; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 24 * dt
        p.vx *= Math.exp(-dt * .8); p.vy *= Math.exp(-dt * .4)
        ctx.globalAlpha = Math.min(1, Math.max(0, p.life) * 2.3); ctx.strokeStyle = p.colour; ctx.lineWidth = 1.8
        ctx.beginPath(); p.trail.forEach((point, i) => i ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)); ctx.lineTo(p.x, p.y); ctx.stroke()
        ctx.fillStyle = p.colour; ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2); ctx.fill()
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
  }, [theme, fireworks])
  return <canvas ref={ref} className="season-particles" />
}
