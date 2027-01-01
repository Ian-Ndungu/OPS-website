import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { useMotionValue, useSpring } from 'motion/react'
import * as motion from 'motion/react-m'
import { candleLight, distantLightning } from '../../lib/seasonalPhysics.js'
import './halloween.css'

const base = '/seasonal/halloween/'
let heroOwner
const webPaths = (() => {
  const angles = [0, .24, .52, .82, 1.12, 1.4, Math.PI / 2]
  const point = (r, a) => [r * Math.cos(a), r * Math.sin(a)]
  const spokes = angles.map(a => `M0 0L${point(155, a).join(' ')}`).join(' ')
  const rings = [25, 51, 83, 117, 151].map(r => {
    let d = `M${point(r, angles[0]).join(' ')}`
    for (let i = 1; i < angles.length; i++) {
      const midpoint = point(r * .87, (angles[i - 1] + angles[i]) / 2)
      d += `Q${midpoint.join(' ')} ${point(r, angles[i]).join(' ')}`
    }
    return d
  }).join(' ')
  return spokes + rings
})()

export default function HalloweenEnvironment({ theme, reduced, preview }) {
  const ref = useRef(null)
  const backgroundRef = useRef(null)
  const { pathname } = useLocation()
  const targetX = useMotionValue(0), targetY = useMotionValue(0)
  const x = useSpring(targetX, { stiffness: 35, damping: 22, mass: 1.3 })
  const y = useSpring(targetY, { stiffness: 35, damping: 22, mass: 1.3 })
  useEffect(() => {
    if (!theme.effects.atmosphere || preview) return
    const owner = Symbol('halloween-hero'); heroOwner = owner
    const root = document.documentElement
    root.style.setProperty('--hallow-hero-image', `url("${theme.background || `${base}haunted-outpost.webp`}")`)
    return () => { if (heroOwner === owner) root.style.removeProperty('--hallow-hero-image') }
  }, [theme.background, theme.effects.atmosphere, preview])
  useEffect(() => {
    if (reduced || theme.intensity === 0 || !theme.effects.atmosphere) return
    const desktop = matchMedia('(min-width: 900px) and (pointer: fine)')
    const move = event => {
      if (!desktop.matches || document.hidden) return
      targetX.set((event.clientX / innerWidth - .5) * 12)
      targetY.set((event.clientY / innerHeight - .5) * 8)
    }
    const reset = () => { targetX.set(0); targetY.set(0) }
    window.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('visibilitychange', reset)
    return () => { window.removeEventListener('pointermove', move); document.removeEventListener('visibilitychange', reset); reset() }
  }, [reduced, theme.intensity, theme.effects.atmosphere, targetX, targetY])

  useEffect(() => {
    const node = ref.current
    let frame, last = 0, elapsed = 0, visible = true
    const paint = () => {
      node.style.setProperty('--candle-a', candleLight(elapsed, .8).toFixed(3))
      node.style.setProperty('--candle-b', candleLight(elapsed, 4.3).toFixed(3))
      const storm = reduced || theme.intensity === 0 ? '0' : distantLightning(elapsed).toFixed(4)
      node.style.setProperty('--storm', storm)
      backgroundRef.current?.style.setProperty('--storm', storm)
    }
    const tick = now => {
      if (!last || now - last >= 1000 / 30) {
        if (last) elapsed += Math.min((now - last) / 1000, .08)
        last = now; paint()
      }
      frame = requestAnimationFrame(tick)
    }
    const resume = () => {
      cancelAnimationFrame(frame); last = 0
      if (!document.hidden && visible && !reduced && theme.intensity > 0 && (theme.effects.lights || theme.effects.atmosphere)) frame = requestAnimationFrame(tick)
    }
    paint()
    const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; resume() })
    observer.observe(node)
    document.addEventListener('visibilitychange', resume); resume()
    return () => { cancelAnimationFrame(frame); observer.disconnect(); document.removeEventListener('visibilitychange', resume) }
  }, [reduced, theme.intensity, theme.effects.lights, theme.effects.atmosphere])

  const background = <div ref={backgroundRef} className={`hallow-world-backdrop${pathname === '/' && !preview ? ' hallow-world-backdrop-home' : ''}`} aria-hidden="true">
    <motion.div className="hallow-backdrop" style={{ x: reduced ? 0 : x, y: reduced ? 0 : y }}>
      <img src={theme.background || `${base}haunted-outpost.webp`} alt="" decoding="async" />
    </motion.div>
    <div className="hallow-night-grade" />
    <div className="hallow-distant-lightning" />
  </div>
  return <><div ref={ref} className="hallow-environment" data-motion-owned aria-hidden="true">
    {theme.effects.atmosphere && <>
      {preview && background}
      <div className="hallow-ground-fog hallow-ground-fog-far" />
      <div className="hallow-ground-fog hallow-ground-fog-mid" />
      <svg className="hallow-web hallow-web-left" viewBox="0 0 160 160"><path d={webPaths} /></svg>
      <svg className="hallow-web hallow-web-right" viewBox="0 0 160 160"><path d={webPaths} /></svg>
    </>}
    {theme.effects.lights && <>
      <div className="hallow-pumpkin hallow-pumpkin-a">
        <div className="hallow-candle-spill" /><div className="hallow-pumpkin-shadow" />
        <img className="hallow-pumpkin-body" src={`${base}pumpkin-round.webp`} alt="" decoding="async" />
        <img className="hallow-pumpkin-emission" src={`${base}pumpkin-round.webp`} alt="" decoding="async" />
      </div>
      <div className="hallow-pumpkin hallow-pumpkin-b">
        <div className="hallow-candle-spill" /><div className="hallow-pumpkin-shadow" />
        <img className="hallow-pumpkin-body" src={`${base}pumpkin-tall.webp`} alt="" decoding="async" />
        <img className="hallow-pumpkin-emission" src={`${base}pumpkin-tall.webp`} alt="" decoding="async" />
      </div>
    </>}
    {theme.effects.atmosphere && <div className="hallow-ground-fog hallow-ground-fog-near" />}
  </div>{theme.effects.atmosphere && !preview && createPortal(background, document.body)}</>
}
