import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { useMotionValue, useSpring } from 'motion/react'
import * as motion from 'motion/react-m'
import { candleLight } from '../../lib/seasonalPhysics.js'
import './holiday-environment.css'

const base = '/seasonal/cinematic/'
const scenes = {
  'new-year': 'new-year', christmas: 'christmas', valentine: 'valentine', easter: 'easter',
  ramadan: 'ramadan', eid: 'eid', madaraka: 'madaraka', jamhuri: 'jamhuri',
}
let heroOwner

// Visual layer only: activation, permissions and effect switches remain in SeasonalProvider.
export default function HolidayEnvironment({ theme, reduced, preview }) {
  const ref = useRef(null)
  const { pathname } = useLocation()
  const image = theme.background || (theme.id === 'mashujaa' ? '/seasonal/aberdare-forest.jpg' : `${base}${scenes[theme.id]}.webp`)
  const lanterns = ['ramadan', 'eid'].includes(theme.id)
  const targetX = useMotionValue(0), targetY = useMotionValue(0)
  const x = useSpring(targetX, { stiffness: 32, damping: 23, mass: 1.2 })
  const y = useSpring(targetY, { stiffness: 32, damping: 23, mass: 1.2 })
  useEffect(() => {
    if (!theme.effects.atmosphere || preview) return
    const owner = Symbol('holiday-hero')
    heroOwner = owner
    document.documentElement.style.setProperty('--holiday-hero-image', `url("${image}")`)
    return () => {
      if (heroOwner === owner) document.documentElement.style.removeProperty('--holiday-hero-image')
    }
  }, [image, preview, theme.effects.atmosphere])
  useEffect(() => {
    if (reduced || theme.intensity === 0 || !theme.effects.atmosphere) return
    const desktop = matchMedia('(min-width: 900px) and (pointer: fine)')
    const move = event => {
      if (!desktop.matches || document.hidden) return
      targetX.set((event.clientX / innerWidth - .5) * 10)
      targetY.set((event.clientY / innerHeight - .5) * 6)
    }
    const reset = () => { targetX.set(0); targetY.set(0) }
    window.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('visibilitychange', reset)
    return () => { window.removeEventListener('pointermove', move); document.removeEventListener('visibilitychange', reset); reset() }
  }, [reduced, theme.intensity, theme.effects.atmosphere, targetX, targetY])
  useEffect(() => {
    if (!lanterns || !theme.effects.lights || reduced || theme.intensity === 0) return
    const node = ref.current
    let frame, last = 0, time = 0, visible = true
    const tick = now => {
      if (!last || now - last >= 1000 / 30) {
        if (last) time += Math.min((now - last) / 1000, .08)
        last = now
        node.style.setProperty('--lantern-a', candleLight(time, 1.7).toFixed(3))
        node.style.setProperty('--lantern-b', candleLight(time, 5.4).toFixed(3))
      }
      frame = requestAnimationFrame(tick)
    }
    const resume = () => {
      cancelAnimationFrame(frame); last = 0
      if (visible && !document.hidden) frame = requestAnimationFrame(tick)
    }
    const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; resume() })
    observer.observe(node); document.addEventListener('visibilitychange', resume); resume()
    return () => { cancelAnimationFrame(frame); observer.disconnect(); document.removeEventListener('visibilitychange', resume) }
  }, [lanterns, theme.effects.lights, reduced, theme.intensity])
  const background = <div className={`holiday-backdrop holiday-scene-${theme.id}${pathname === '/' && !preview ? ' holiday-backdrop-home' : ''}`} aria-hidden="true">
    <motion.div className="holiday-photo" style={{ x: reduced ? 0 : x, y: reduced ? 0 : y }}>
      <img src={image} alt="" decoding="async" />
    </motion.div>
    <div className="holiday-colour-grade" />
    <div className="holiday-depth-haze" />
    <div className="holiday-light-shaft" />
    {theme.id === 'mashujaa' && <><img className="holiday-archive" src="/seasonal/kenyatta-1966.jpg" alt="" decoding="async" /><div className="season-heritage-grain" /></>}
  </div>
  return <>
    <div ref={ref} className={`holiday-environment holiday-scene-${theme.id}`} aria-hidden="true" data-motion-owned>
      {theme.effects.atmosphere && preview && background}
      {lanterns && theme.effects.lights && [0, 1].map(i => <div key={i} className={`holiday-lantern holiday-lantern-${i}`}>
        <span className="holiday-lantern-spill" />
        <img src={`${base}brass-lantern.webp`} alt="" decoding="async" />
        <img className="holiday-lantern-emission" src={`${base}brass-lantern.webp`} alt="" decoding="async" />
      </div>)}
      {theme.id === 'christmas' && theme.effects.lights && <div className="holiday-light-strand">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>}
    </div>
    {theme.effects.atmosphere && !preview && createPortal(background, document.body)}
  </>
}
