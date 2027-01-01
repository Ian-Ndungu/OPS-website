import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../lib/auth'
import { useLocation } from 'react-router-dom'
import { AnimatePresence, useReducedMotion } from 'motion/react'
import './seasonal.css'
import { SeasonalContext as Context, useSeasonal } from './context'
export { useSeasonal } from './context'

const Stage = lazy(() => import('./SeasonalStage'))
class SeasonalBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? null : this.props.children }
}
const storage = (kind, key, value) => { try { if (value === undefined) return window[kind].getItem(key); window[kind].setItem(key, value) } catch {} }

export default function SeasonalProvider({ children }) {
  const { user } = useAuth()
  const [active, setActive] = useState(null)
  const [preview, setPreview] = useState(null)
  const [disabled, setDisabled] = useState(() => storage('localStorage', 'ops-seasonal-disabled') === '1')
  const [ready, setReady] = useState(false)
  const [offset, setOffset] = useState(0)
  const reduced = useReducedMotion()
  const { pathname } = useLocation()
  const refresh = useCallback(async signal => {
    // Optional decoration must never hold up application readiness or authentication.
    try {
      const res = await fetch('/api/seasonal', { signal, cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()
      setActive(current => JSON.stringify(current) === JSON.stringify(data.active) ? current : data.active)
      setOffset(Date.parse(data.server_time) - Date.now())
    } catch { /* Preserve the ordinary website if the seasonal service is unavailable. */ }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    const check = () => { document.documentElement.dataset.seasonPaused = String(document.hidden); if (!document.hidden) refresh(controller.signal) }
    check()
    const timer = setInterval(check, 60000)
    document.addEventListener('visibilitychange', check)
    const saved = () => refresh(controller.signal)
    window.addEventListener('ops-seasonal-updated', saved)
    return () => { controller.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', check); window.removeEventListener('ops-seasonal-updated', saved) }
  }, [refresh])
  useEffect(() => {
    const check = () => {
      if (!document.querySelector('.deployment-loader')) { setReady(true); observer.disconnect() }
    }
    const observer = new MutationObserver(check)
    observer.observe(document.body, { childList: true, subtree: true })
    check()
    return () => observer.disconnect()
  }, [])
  useEffect(() => { if (!pathname.startsWith('/admin/seasonal')) setPreview(null) }, [pathname])
  const theme = preview || active
  const loaderTheme = theme && (!!user || !disabled || preview) ? theme : null
  const visible = Boolean(ready && loaderTheme)
  useEffect(() => {
    const root = document.documentElement
    if (visible) {
      root.dataset.season = theme.id
      root.dataset.seasonAtmosphere = String(theme.effects.atmosphere)
      root.dataset.seasonMotion = reduced || theme.intensity === 0 ? 'off' : 'on'
      root.style.setProperty('--season-strength', String(.4 + theme.intensity * .6))
      root.style.setProperty('--season-colour', theme.colours[0])
      root.style.setProperty('--season-secondary', theme.colours[1])
      root.style.setProperty('--season-tertiary', theme.colours[2] || theme.colours[0])
    }
    return () => { delete root.dataset.season; delete root.dataset.seasonAtmosphere; delete root.dataset.seasonMotion; root.style.removeProperty('--season-strength'); root.style.removeProperty('--season-colour'); root.style.removeProperty('--season-secondary'); root.style.removeProperty('--season-tertiary') }
  }, [visible, theme, reduced])
  const toggle = () => setDisabled(current => { storage('localStorage', 'ops-seasonal-disabled', current ? '0' : '1'); return !current })
  const value = useMemo(() => ({ theme: visible ? theme : null, loaderTheme, preview, setPreview, refresh }), [visible, theme, loaderTheme, preview, refresh])
  return <Context.Provider value={value}>{children}
    <AnimatePresence>{visible && <SeasonalBoundary key={theme.id + Boolean(preview)}><Suspense fallback={null}><Stage theme={theme} reduced={reduced} preview={Boolean(preview)} offset={offset} /></Suspense></SeasonalBoundary>}</AnimatePresence>
    {ready && theme && (preview || !user || theme.id === 'mashujaa') && <div className="season-controls" data-motion-owned>
      {theme.id === 'mashujaa' && <a className="season-credit" href="/seasonal/credits.txt" target="_blank" rel="noreferrer">Image credits</a>}
      {preview ? <button onClick={() => setPreview(null)} className="season-control">End preview</button> : !user ? <button onClick={toggle} className="season-control" aria-pressed={!disabled}>{disabled ? 'Enable seasonal effects' : 'Seasonal effects on · Disable'}</button> : null}
    </div>}
  </Context.Provider>
}

export function SeasonalLogo() {
  const { theme } = useSeasonal() || {}
  const decorated = theme?.effects.logo
  return <span className={decorated ? `season-logo season-logo-${theme.id}` : 'season-logo'} aria-hidden="true">
    {decorated && theme.logo ? <img src={theme.logo} width="24" height="24" alt="" /> : <svg width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="rgb(var(--accent))" strokeWidth="3.4" strokeDasharray="9 3.2" strokeLinecap="round" /></svg>}
    {decorated && ['ramadan', 'eid'].includes(theme.id) && <span className="season-crescent">☾</span>}
  </span>
}
