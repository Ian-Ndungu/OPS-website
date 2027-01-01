import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence } from 'motion/react'
import * as motion from 'motion/react-m'
import ParticleField from './particles'
import { SeasonalLogo } from './SeasonalProvider'
import { sampleCloth } from '../../lib/seasonalPhysics.js'

function Flag({ reduced, intensity }) {
  const canvasRef = useRef(null)
  const imageRef = useRef(null)
  useEffect(() => {
    const canvas = canvasRef.current, image = imageRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const texture = document.createElement('canvas'); texture.width = 900; texture.height = 600
    const paint = texture.getContext('2d')
    if (!paint) return
    const low = matchMedia('(max-width: 640px)').matches || (navigator.hardwareConcurrency || 4) <= 4
    const segments = low ? 36 : 64
    let frame, time = .7, last = 0, loaded = false, inView = true
    const draw = () => {
      ctx.clearRect(0, 0, 320, 230)
      const metal = ctx.createLinearGradient(12, 0, 15, 0)
      metal.addColorStop(0, '#39433f'); metal.addColorStop(.5, '#b7b9a7'); metal.addColorStop(1, '#323c38')
      ctx.fillStyle = metal; ctx.fillRect(12, 12, 2.2, 209)
      // The print keeps its proper proportions; narrow strips follow a shallow 3D fold.
      for (let i = 0; i < segments; i++) {
        const u = i / segments, v = (i + 1) / segments
        const left = sampleCloth(u, time, intensity), right = sampleCloth(v, time, intensity)
        const x = 15 + u * 282 + left.z * .35, next = 15 + v * 282 + right.z * .35
        const y = 20 + left.y, h = 188 * (1 + left.z * .0007)
        const w = Math.max(.2, next - x) + .45
        ctx.drawImage(texture, u * 900, 0, 900 / segments, 600, x, y, w, h)
        const slope = (right.z - left.z) / (282 / segments)
        const light = .84 - slope * .3
        ctx.fillStyle = light < .86 ? `rgba(8,17,13,${Math.min(.42, Math.max(0, .94 - light))})` : `rgba(235,226,199,${Math.min(.16, (light - .86) * .22)})`
        ctx.fillRect(x, y, w, h)
      }
      ctx.strokeStyle = '#e2ded166'; ctx.lineWidth = .65
      ctx.beginPath(); ctx.moveTo(17, 22); ctx.lineTo(17, 205); ctx.stroke()
      canvas.style.opacity = '1'; image.style.visibility = 'hidden'
    }
    const resize = () => {
      const box = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, low ? 1.5 : 2)
      canvas.width = Math.max(1, box.width * dpr); canvas.height = Math.max(1, box.height * dpr)
      ctx.setTransform(canvas.width / 320, 0, 0, canvas.height / 230, 0, 0)
      if (loaded) draw()
    }
    const tick = now => {
      if (!last || now - last >= 1000 / 30) {
        if (last) time += Math.min((now - last) / 1000, .07)
        last = now; draw()
      }
      frame = requestAnimationFrame(tick)
    }
    const resume = () => {
      cancelAnimationFrame(frame); last = 0
      if (loaded && !document.hidden && inView && !reduced && intensity > 0) frame = requestAnimationFrame(tick)
    }
    const load = () => {
      if (loaded || !image.naturalWidth) return
      paint.drawImage(image, 0, 0, 900, 600)
      // Fine irregular fibre grain is baked once, not animated or filtered each frame.
      let seed = 19
      for (let i = 0; i < 12000; i++) {
        seed = (seed * 16807) % 2147483647; const x = seed % 900
        seed = (seed * 16807) % 2147483647; const y = seed % 600
        paint.fillStyle = i % 2 ? '#faf4df07' : '#09150c09'; paint.fillRect(x, y, 1, 1)
      }
      loaded = true; resize(); resume()
    }
    const observer = new ResizeObserver(resize); observer.observe(canvas)
    const visible = new IntersectionObserver(entries => { inView = entries[0].isIntersecting; resume() }); visible.observe(canvas)
    image.addEventListener('load', load); if (image.complete) load()
    document.addEventListener('visibilitychange', resume)
    return () => { cancelAnimationFrame(frame); observer.disconnect(); visible.disconnect(); image.removeEventListener('load', load); document.removeEventListener('visibilitychange', resume) }
  }, [reduced, intensity])
  return <span className="season-flag" aria-hidden="true"><img ref={imageRef} src="/seasonal/kenya-flag.svg" alt="" decoding="async" /><canvas ref={canvasRef} /></span>
}
function Lantern() {
  return <svg className="season-lantern" viewBox="0 0 60 160" aria-hidden="true"><path d="M30 0v50m-9 12 9-12 9 12m-23 3h28l5 40-19 19-19-19Zm14 0v55m-13-42h26m-29 27h32" fill="none" stroke="currentColor" strokeWidth="1.5"/><ellipse cx="30" cy="90" rx="8" ry="16" fill="currentColor" opacity=".14"/></svg>
}
function Midnight({ offset }) {
  const [now, setNow] = useState(() => Date.now() + offset)
  useEffect(() => { const timer = setInterval(() => setNow(Date.now() + offset), 1000); return () => clearInterval(timer) }, [offset])
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const date = Object.fromEntries(parts.map(p => [p.type, p.value]))
  if (date.month !== '12' || date.day !== '31') return null
  const seconds = Math.max(0, Math.floor((Date.parse(`${Number(date.year) + 1}-01-01T00:00:00+03:00`) - now) / 1000))
  const digits = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
  return <p className="season-countdown"><span>NAIROBI MIDNIGHT</span><time>{digits}</time></p>
}

export default function SeasonalStage({ theme, reduced, preview, offset }) {
  const [previewFrame, setPreviewFrame] = useState(null)
  const [welcome, setWelcome] = useState(false)
  const eligible = useRef(null)
  useEffect(() => {
    if (!preview) { setPreviewFrame(null); return }
    const find = () => setPreviewFrame(document.querySelector('.season-preview-arena'))
    find()
    const observer = new MutationObserver(find)
    observer.observe(document.getElementById('root'), { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [preview])
  useEffect(() => {
    if (!theme.effects.welcome) return
    if (eligible.current === null) {
      let seen = false
      try { seen = sessionStorage.getItem('ops-seasonal-welcome') === '1' } catch {}
      eligible.current = preview || !seen
    }
    if (!eligible.current) return
    setWelcome(true)
    if (!preview) try { sessionStorage.setItem('ops-seasonal-welcome', '1') } catch {}
    const timer = setTimeout(() => setWelcome(false), 6500)
    return () => clearTimeout(timer)
  }, [theme.id, theme.effects.welcome, preview])
  const national = ['madaraka', 'mashujaa', 'jamhuri'].includes(theme.id)
  const islamic = ['ramadan', 'eid'].includes(theme.id)
  const effects = <motion.div initial={reduced ? false : { opacity: 0 }} animate={{ opacity: .65 + theme.intensity * .35 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : .4 }} style={{ '--season-colour': theme.colours[0], '--season-secondary': theme.colours[1] }} className={`season-world ${preview ? 'season-world-preview' : 'season-world-global'}${national ? ` season-nation season-nation-${theme.id}` : ''}`} aria-hidden="true" data-motion-owned>
    {theme.effects.atmosphere && <>
      {theme.background && <img src={theme.background} alt="" className="season-background" decoding="async" />}
      <div className="season-atmosphere" />
      {theme.id === 'halloween' && <div className="season-fog" />}
      {national && <>
        <div className="season-national-light" />
        <div className="season-national-mist" />
        {theme.id === 'mashujaa' && <>
          {!theme.background && <img src="/seasonal/aberdare-forest.jpg" className="season-heritage-forest" alt="" decoding="async" />}
          <img src="/seasonal/kenyatta-1966.jpg" className="season-heritage-archive" alt="" decoding="async" />
          <div className="season-heritage-grain" />
        </>}
      </>}
    </>}
    {!reduced && <ParticleField theme={theme} fireworks viewport={!preview} />}
    {theme.effects.lights && theme.id === 'christmas' && <div className="season-lights">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>}
    {national && theme.effects.logo && <Flag reduced={reduced} intensity={theme.intensity} />}
    {islamic && theme.effects.lights && <><Lantern /><svg className="season-moon" viewBox="0 0 100 100"><path d="M68 15A38 38 0 1 0 85 72 36 36 0 0 1 68 15Z" fill="none" stroke="currentColor" strokeWidth="1.2"/><path d="m79 23 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="currentColor"/></svg></>}
    {theme.id === 'easter' && theme.effects.atmosphere && <div className="season-dawn"><i /><i /><i /></div>}
    {theme.id === 'valentine' && theme.effects.atmosphere && <div className="season-rose-ribbon" />}
  </motion.div>
  return <>
    {(!preview || previewFrame) && createPortal(effects, preview ? previewFrame : document.body)}
    <AnimatePresence>{welcome && <motion.aside className="season-welcome" key="welcome" data-motion-owned
      role="status" initial={reduced ? false : { opacity: 0, y: 12, filter: 'blur(2px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: 8 }} transition={{ duration: .35 }}>
      <div className="season-welcome-brand"><SeasonalLogo /><span>OPS KE / {preview ? 'THEME PREVIEW' : theme.name}</span><button aria-label="Dismiss seasonal greeting" onClick={() => setWelcome(false)}>×</button></div>
      <p>{theme.greeting}</p>
      {theme.id === 'new-year' && <Midnight offset={offset} />}
    </motion.aside>}</AnimatePresence>
    {theme.id === 'new-year' && !welcome && <div className="season-midnight"><Midnight offset={offset} /></div>}
  </>
}
