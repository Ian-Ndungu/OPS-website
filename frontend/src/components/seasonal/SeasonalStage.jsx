import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence } from 'motion/react'
import * as motion from 'motion/react-m'
import ParticleField from './particles'
import { SeasonalLogo } from './SeasonalProvider'

function Flag() {
  return <svg className="season-flag" viewBox="0 0 90 60" aria-hidden="true"><path fill="#101916" d="M0 0h90v18H0z"/><path fill="#f5f2e8" d="M0 18h90v24H0z"/><path fill="#a8303d" d="M0 21h90v18H0z"/><path fill="#287d50" d="M0 42h90v18H0z"/><path d="m37 10 16 40m0-40L37 50" stroke="#f5f2e8" strokeWidth="2"/><ellipse cx="45" cy="30" rx="9" ry="17" fill="#a8303d" stroke="#f5f2e8" strokeWidth="1.5"/><path d="M45 14v32M38 22l5 8-5 8m14-16-5 8 5 8" stroke="#f5f2e8" strokeWidth="1.5"/></svg>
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
  const [hero, setHero] = useState(null)
  const [welcome, setWelcome] = useState(false)
  const eligible = useRef(null)
  useEffect(() => {
    const find = () => setHero(document.querySelector('.home-arena, .season-preview-arena'))
    find()
    const observer = new MutationObserver(find)
    observer.observe(document.getElementById('root'), { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])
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
  const effects = <motion.div initial={reduced ? false : { opacity: 0 }} animate={{ opacity: .65 + theme.intensity * .35 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : .4 }} style={{ '--season-colour': theme.colours[0], '--season-secondary': theme.colours[1] }} className={`season-world ${hero ? 'season-world-hero' : ''}`} aria-hidden="true" data-motion-owned>
    {theme.effects.atmosphere && <>
      {theme.background && <img src={theme.background} alt="" className="season-background" decoding="async" />}
      <div className="season-atmosphere" />
      {theme.id === 'halloween' && <div className="season-fog" />}
    </>}
    {!reduced && <ParticleField theme={theme} fireworks={Boolean(hero)} />}
    {theme.effects.lights && theme.id === 'christmas' && <div className="season-lights">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>}
    {national && theme.effects.logo && <Flag />}
    {islamic && theme.effects.lights && <><Lantern /><svg className="season-moon" viewBox="0 0 100 100"><path d="M68 15A38 38 0 1 0 85 72 36 36 0 0 1 68 15Z" fill="none" stroke="currentColor" strokeWidth="1.2"/><path d="m79 23 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="currentColor"/></svg></>}
    {theme.id === 'easter' && theme.effects.atmosphere && <div className="season-dawn"><i /><i /><i /></div>}
    {theme.id === 'valentine' && theme.effects.atmosphere && <div className="season-rose-ribbon" />}
  </motion.div>
  return <>
    {hero ? createPortal(effects, hero) : effects}
    <AnimatePresence>{welcome && <motion.aside className="season-welcome" key="welcome" data-motion-owned
      role="status" initial={reduced ? false : { opacity: 0, y: 12, filter: 'blur(2px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: 8 }} transition={{ duration: .35 }}>
      <div className="season-welcome-brand"><SeasonalLogo /><span>OPS KE / {preview ? 'THEME PREVIEW' : theme.name}</span><button aria-label="Dismiss seasonal greeting" onClick={() => setWelcome(false)}>×</button></div>
      <p>{theme.greeting}</p>
      {theme.id === 'new-year' && <Midnight offset={offset} />}
    </motion.aside>}</AnimatePresence>
    {theme.id === 'new-year' && !welcome && <div className="season-midnight"><Midnight offset={offset} /></div>}
  </>
}
