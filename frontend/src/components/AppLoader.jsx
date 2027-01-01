import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react'
import { AnimatePresence, useReducedMotion } from 'motion/react'
import * as motion from 'motion/react-m'
import { useAuth } from '../lib/auth'
import { startup } from '../lib/startup'
import { useSeasonal } from './seasonal/context'
import { loaderThemeStyle } from './seasonal/scenes'
import './seasonal/seasonal-loader.css'

const SeasonalLoaderScene = lazy(() => import('./seasonal/SeasonalLoaderScene'))

export function OpsEmblem({ compact = false }) {
  const { loaderTheme: theme } = useSeasonal() || {}
  const reduced = useReducedMotion()
  const decorated = theme?.effects.logo
  return <div className={compact ? 'ops-emblem ops-emblem-compact' : 'ops-emblem'} aria-hidden="true"
    data-loader-season={decorated ? theme.id : undefined} data-loader-motion={reduced || theme?.intensity === 0 ? 'off' : 'on'} style={loaderThemeStyle(theme)}>
    {decorated && theme.logo ? <img className="ops-emblem-image" src={theme.logo} alt="" /> :
    <svg viewBox="0 0 100 100" fill="none">
      <circle cx="50" cy="50" r="35.4" stroke="currentColor" strokeWidth="14.2" strokeDasharray="37.5 13.3" strokeLinecap="round" />
    </svg>}
    {decorated && <i className="ops-emblem-season-trim" />}
    {!compact && <span>OPSKe</span>}
  </div>
}

export default function AppLoader({ children }) {
  const { ready } = useAuth()
  const { loaderTheme: theme } = useSeasonal() || {}
  const activity = useSyncExternalStore(startup.subscribe, startup.getSnapshot)
  const reduce = useReducedMotion()
  const [fontsReady, setFontsReady] = useState(false)
  const [connection, setConnection] = useState('pending')
  const [timedOut, setTimedOut] = useState(false)
  const [finished, setFinished] = useState(false)
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    document.getElementById('boot-fallback')?.remove()
    let active = true
    document.fonts.ready.then(() => { if (active) setFontsReady(true) })
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 60000)
    fetch('/api/health', { signal: controller.signal }).then(async response => {
      if (!response.ok || !(await response.json()).ok) throw new Error('Unavailable')
      if (active) setConnection('ready')
    }).catch(() => { if (active) setConnection('failed') }).finally(() => clearTimeout(timeout))
    return () => { active = false; clearTimeout(timeout); controller.abort() }
  }, [])

  useEffect(() => {
    if (finished) return
    const timer = setTimeout(() => setTimedOut(true), 60000)
    return () => clearTimeout(timer)
  }, [finished])

  const failed = timedOut || connection === 'failed' || activity.failed
  const complete = ready && fontsReady && connection === 'ready' && activity.pending === 0 && !failed
  useEffect(() => {
    if (!complete || finished) return
    // Wait for the ready React render to paint, without an animation timer.
    let second
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => { startup.finish(); setFinished(true) })
    })
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second) }
  }, [complete, finished])

  useEffect(() => {
    if (revealed) return
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow }
  }, [revealed])

  const status = failed ? 'CONNECTION INTERRUPTED' : finished ? 'DEPLOYMENT READY'
    : connection !== 'ready' ? 'ESTABLISHING CONNECTION'
      : !ready || activity.pending ? 'SYNCHRONIZING CLAN DATA' : 'PREPARING INTERFACE'

  return <>
    <div inert={!revealed ? '' : undefined} aria-hidden={!revealed ? true : undefined}>{children}</div>
    <AnimatePresence onExitComplete={() => setRevealed(true)}>
      {!finished && <motion.div key="initial-loader" className="deployment-loader" role="status" aria-live="polite"
        data-loader-season={theme?.id} data-loader-motion={reduce || theme?.intensity === 0 ? 'off' : 'on'} style={loaderThemeStyle(theme)}
        initial={false} exit={reduce ? { opacity: 0 } : { clipPath: 'inset(50% 0 50% 0)' }}
        transition={{ duration: reduce ? .1 : .38, ease: [.7, 0, .25, 1] }}>
        {theme && <Suspense fallback={null}><SeasonalLoaderScene theme={theme} reduced={reduce} /></Suspense>}
        <div className="deployment-contours" aria-hidden="true">
          <svg viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice" fill="none">
            {[0, 1, 2, 3, 4, 5, 6].map(i => <path key={i} transform={`translate(${i * -14} ${i * 10}) scale(${1 + i * .04})`} d="M-80 280C90 100 210 500 400 230S700 100 850 260 1120 70 1150 240M-90 520C100 300 290 660 490 430S800 340 1110 480" />)}
          </svg>
        </div>
        <span className="deployment-mark deployment-mark-tr" aria-hidden="true">MEMBER OPERATIONS</span>
        <div className="deployment-core">
          <motion.div className="deployment-radar" aria-hidden="true" exit={reduce ? { opacity: 0 } : { opacity: 0, scale: .85 }} transition={{ duration: .2 }}>
            <svg viewBox="0 0 300 300" fill="none">
              <circle className="radar-track" cx="150" cy="150" r="138" />
              {Array.from({ length: 12 }, (_, i) => <path className="radar-segment" key={i} d="M150 20a130 130 0 0 1 48 9" transform={`rotate(${i * 30} 150 150)`} style={{ animationDelay: `${i * 80}ms` }} />)}
              <path className="radar-sweep" d="M150 150V16" />
            </svg>
          </motion.div>
          <motion.div className="deployment-logo" exit={reduce ? { opacity: 0 } : { scale: 1.04, opacity: 0 }} transition={{ duration: .24 }}><OpsEmblem /></motion.div>
          <div className="deployment-targeting" aria-hidden="true">
            <span /><span /><span /><span />
          </div>
          <div className="deployment-orbit" aria-hidden="true"><span /></div>
          <div className="deployment-beam" aria-hidden="true" />
        </div>
        <div className="deployment-status">
          {theme && <p className="deployment-season-label">{theme.name} / OPS KE</p>}
          <p className={`deployment-status-label ${failed ? 'deployment-status-failed' : ''}`}><span className="deployment-signal" aria-hidden="true" />{status}</p>
          {failed ? <div className="deployment-retry">
            <p>Clan services could not be reached. Check your connection and try again.</p>
            <button type="button" onClick={() => window.location.reload()}>Retry connection</button>
          </div> : <>
            <div className="deployment-progress" aria-label="Loading application services">
              <span /><i aria-hidden="true" />
            </div>
            <p className="deployment-checks">{connection === 'ready' ? 'CONNECTION SECURE' : 'CONNECTING TO CLAN SERVICES'}
              {activity.completed > 0 && ` · ${activity.completed} REQUESTS COMPLETE`}</p>
          </>}
        </div>
        <span className="deployment-mark deployment-mark-bl" aria-hidden="true">ONE TEAM. ONE MISSION.</span>
        <span className="deployment-mark deployment-mark-br" aria-hidden="true">OPS KE COMMAND</span>
      </motion.div>}
    </AnimatePresence>
    {finished && !revealed && <span className="deployment-ready" role="status">DEPLOYMENT READY</span>}
  </>
}
