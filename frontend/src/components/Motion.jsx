import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import * as motion from 'motion/react-m'
import { animate, useInView, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react'
import { useLocation, useNavigationType } from 'react-router-dom'

function useMobileMotion() {
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 640px), (pointer: coarse)').matches)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 640px), (pointer: coarse)')
    const update = () => setMobile(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return mobile
}

export const spring = { type: 'spring', stiffness: 190, damping: 28, mass: .8 }

/** Animate navigation without remounting forms, dialogs, or the auth provider. */
export function MotionPage({ children, className }) {
  const root = useRef(null)
  const { pathname } = useLocation()
  const navigation = useNavigationType()
  useLayoutEffect(() => {
    if (navigation !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname, navigation])
  const reduce = useReducedMotion()
  const mobile = useMobileMotion()

  useEffect(() => {
    const element = root.current
    if (reduce || !element) return
    const entrance = animate(element, { opacity: [.65, 1], y: [6, 0], filter: mobile ? ['none', 'none'] : ['blur(2px)', 'none'] }, { duration: .24 })
    entrance.then(() => { element.style.transform = ''; element.style.filter = '' })
    return () => { entrance.cancel(); element.style.opacity = ''; element.style.filter = ''; element.style.transform = '' }
  }, [pathname, reduce, mobile])

  useEffect(() => {
    const element = root.current
    if (!element || reduce || !('IntersectionObserver' in window)) return
    const seen = new WeakSet()
    const pending = new Set()
    const running = new Map()
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue
        observer.unobserve(target)
        const control = animate(target, { opacity: [0, 1], y: [16, 0] }, { ...spring, delay: Number(target.dataset.revealDelay || 0) })
        pending.delete(target)
        running.set(target, control)
        control.then(() => {
          if (running.get(target) !== control) return
          target.style.opacity = ''
          target.style.transform = ''
          running.delete(target)
        })
      }
    }, { threshold: 0, rootMargin: '0px 0px -24px 0px' })
    const discover = () => {
      for (const target of pending) {
        if (target.isConnected) continue
        observer.unobserve(target)
        target.style.opacity = ''
        pending.delete(target)
      }
      for (const [target, control] of running) {
        if (target.isConnected) continue
        control.cancel()
        target.style.opacity = ''
        target.style.transform = ''
        running.delete(target)
      }
      for (const target of element.querySelectorAll('section, article, li.card, li.tile, [data-reveal]')) {
        if (seen.has(target) || target.closest('[role="dialog"], [data-motion-owned]')) continue
        seen.add(target)
        const parent = target.parentElement.closest('section, article, li.card, li.tile, [data-reveal]')
        if (parent && element.contains(parent) && pending.has(parent)) continue
        // Content already visible stays visible. Only upcoming scroll content waits.
        if (target.getBoundingClientRect().top < window.innerHeight - 24) continue
        const siblings = Array.from(target.parentElement.children)
        target.dataset.revealDelay = String(Math.min(siblings.indexOf(target), 4) * .035)
        target.style.opacity = '0'
        pending.add(target)
        observer.observe(target)
      }
    }
    discover()
    const mutations = new MutationObserver(records => {
      if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === 1))) discover()
    })
    mutations.observe(element, { childList: true, subtree: true })
    const showFocused = event => {
      for (const target of pending) {
        if (!target.contains(event.target)) continue
        observer.unobserve(target)
        target.style.opacity = ''
        pending.delete(target)
      }
    }
    element.addEventListener('focusin', showFocused)
    return () => {
      observer.disconnect()
      mutations.disconnect()
      element.removeEventListener('focusin', showFocused)
      for (const [target, control] of running) {
        control.cancel()
        target.style.opacity = ''
        target.style.transform = ''
      }
      for (const target of pending) target.style.opacity = ''
    }
  }, [pathname, reduce])

  return <main ref={root} className={className}>{children}</main>
}

export function HeroFrame({ children, ...props }) {
  const ref = useRef(null)
  const reduce = useReducedMotion()
  const mobile = useMobileMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const distance = useTransform(scrollYProgress, [0, 1], [0, 48])
  const y = useSpring(distance, spring)
  return <motion.section {...props} ref={ref} data-motion-owned
    initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
    <motion.div aria-hidden="true" className="hero-ambient" style={{ y: reduce || mobile ? 0 : y }} />
    {children}
  </motion.section>
}

export function Counter({ value, className }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true })
  const reduce = useReducedMotion()
  useEffect(() => {
    if (!ref.current || typeof value !== 'number' || !Number.isFinite(value) || !inView || reduce) return
    const element = ref.current
    const control = animate(0, value, { duration: .85, ease: [.2, .7, .2, 1], onUpdate: latest => {
      element.textContent = Number.isInteger(value) ? Math.round(latest).toLocaleString('en-KE') : latest.toLocaleString('en-KE', { maximumFractionDigits: 2 })
    } })
    return () => { control.stop(); element.textContent = value.toLocaleString('en-KE') }
  }, [value, inView, reduce])
  return <span className={className} aria-label={String(value)}>
    <span aria-hidden="true" ref={ref}>{typeof value === 'number' ? value.toLocaleString('en-KE') : value}</span>
  </span>
}
