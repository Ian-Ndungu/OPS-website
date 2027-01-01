import { useEffect, useRef } from 'react'

// One bounded canvas; no per-frame React updates, timers or particle DOM nodes.
export default function ParticleField({ theme, fireworks }) {
  const ref = useRef(null)
  useEffect(() => {
    if ((!theme.effects.particles && !(fireworks && theme.id === 'new-year' && theme.effects.fireworks)) || theme.intensity === 0) return
    const canvas = ref.current, ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return
    const small = matchMedia('(max-width: 640px)').matches
    const low = small || (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 8) <= 4 || navigator.connection?.saveData
    const snow = theme.id === 'christmas'
    const count = Math.round((low ? 23 : 65) * theme.intensity)
    let width = 1, height = 1, frame, last = 0, nextBurst = 0, elapsed = 0, poorFrames = 0, density = 1
    let particles = [], sparks = [], scroll = 0, inView = true
    const particle = () => ({ x: Math.random() * width, y: Math.random() * height, z: .3 + Math.random() * .7,
      phase: Math.random() * Math.PI * 2, colour: theme.colours[Math.floor(Math.random() * theme.colours.length)] })
    const resize = () => {
      const rect = canvas.getBoundingClientRect(); width = rect.width; height = rect.height
      const dpr = Math.min(devicePixelRatio || 1, low ? 1.25 : 1.75)
      canvas.width = width * dpr; canvas.height = height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      particles = Array.from({ length: count }, particle); sparks = []
    }
    const observer = new ResizeObserver(resize); observer.observe(canvas); resize()
    const onScroll = () => { scroll = small ? 0 : Math.min(window.scrollY, height) * .035 }
    window.addEventListener('scroll', onScroll, { passive: true })
    const draw = time => {
      const gap = last ? time - last : 16.7
      const dt = Math.min(gap / 1000, .05); last = time; elapsed += dt
      // Degrade automatically when actual frame cadence remains low.
      if (gap > 35 && ++poorFrames > 50) { density = .5; sparks = sparks.slice(0, 45) }
      ctx.clearRect(0, 0, width, height)
      if (theme.effects.particles) particles.slice(0, Math.ceil(count * density)).forEach(p => {
        p.y += (snow ? 13 : -8) * p.z * dt
        p.x += Math.sin(elapsed * .35 + p.phase) * (snow ? 9 : 4) * dt
        if (p.y > height + 6) p.y = -6
        if (p.y < -6) p.y = height + 6
        if (p.x < 0) p.x = width
        if (p.x > width) p.x = 0
        ctx.globalAlpha = (snow ? .45 : .24) * p.z
        ctx.fillStyle = p.colour; ctx.beginPath(); ctx.arc(p.x, (p.y + scroll * p.z) % height, (snow ? 2.3 : 1.6) * p.z, 0, Math.PI * 2); ctx.fill()
      })
      if (theme.id === 'new-year' && fireworks && theme.effects.fireworks && elapsed > nextBurst) {
        const x = width * (.55 + Math.random() * .4), y = height * (.1 + Math.random() * .3)
        for (let i = 0; i < (low ? 18 : 40) * density; i++) {
          const a = Math.random() * Math.PI * 2, speed = 12 + Math.random() * 52
          sparks.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 1, colour: theme.colours[i % theme.colours.length] })
        }
        nextBurst = elapsed + 3.8 / Math.max(.2, theme.intensity)
      }
      sparks = sparks.filter(p => p.life > 0)
      sparks.forEach(p => {
        p.life -= dt * .65; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 14 * dt
        ctx.globalAlpha = Math.max(0, p.life) * .55; ctx.strokeStyle = p.colour; ctx.lineWidth = 1
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * .06, p.y - p.vy * .06); ctx.stroke()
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
