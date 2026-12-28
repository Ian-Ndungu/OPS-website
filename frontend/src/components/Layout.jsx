import { useEffect, useId, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api, fmtDate } from '../lib/api'
import { useAuth } from '../lib/auth'
import { MotionPage } from './Motion'
import { AnimatePresence } from 'motion/react'
import * as motion from 'motion/react-m'

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/mythic-circle', label: 'Mythic Circle' },
  { to: '/results', label: 'Results' },
  { to: '/tournaments', label: 'Tournaments' },
  { to: '/announcements', label: 'Announcements' },
]

function currentTheme() {
  const set = document.documentElement.dataset.theme
  if (set) return set
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function ThemeToggle({ value, onChange } = {}) {
  const [localTheme, setLocalTheme] = useState(currentTheme)
  const theme = value ?? localTheme
  const flip = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try { localStorage.setItem('ops_theme', next) } catch { /* storage unavailable */ }
    if (onChange) onChange(next)
    else setLocalTheme(next)
  }
  return (
    <button type="button" className="btn-ghost h-11 w-11 shrink-0 !px-0" onClick={flip} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title="Switch theme">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        {theme === 'dark'
          ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>
          : <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />}
      </svg>
    </button>
  )
}

function Bell() {
  const panelId = useId()
  const container = useRef(null)
  const button = useRef(null)
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  const load = () => api.get('/api/notifications').then(setItems).catch(() => {})
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [])
  useEffect(() => {
    if (!open) return
    const dismiss = event => {
      if (!container.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])
  const unread = items.filter((n) => !n.read).length
  const read = async (n) => { await api.post(`/api/notifications/${n.id}/read`).catch(() => {}); load() }
  return (
    <div ref={container} className="shrink-0 sm:relative" onKeyDown={event => {
      if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false); button.current?.focus() }
    }}>
      <button ref={button} type="button" className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ops-raised text-white transition-colors hover:bg-ops-line focus-visible:outline focus-visible:outline-2 focus-visible:outline-ops-accent" onClick={() => setOpen(!open)} aria-controls={panelId} aria-label={`Notifications, ${unread} unread`} aria-expanded={open}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0" /></svg>
        {unread > 0 && <span className="num absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-ops-accent px-1 text-xs font-bold text-ops-on-accent">{unread > 99 ? '99+' : unread}</span>}
      </button>
      <AnimatePresence>{open && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: .16 }} id={panelId} role="region" aria-label="Notifications" className="motion-panel absolute inset-x-2 top-full z-40 mt-2 max-h-[min(65dvh,32rem)] min-w-0 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain whitespace-normal rounded-2xl bg-ops-card p-2 shadow-lg shadow-black/15 ring-1 ring-ops-line sm:inset-x-auto sm:right-0 sm:w-80 sm:shadow-xl">
          <div className="flex items-center justify-between gap-3 border-b border-ops-line px-3 py-2">
            <span className="text-sm font-semibold">Notifications</span>
            <button type="button" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ops-mute hover:bg-ops-raised hover:text-white" aria-label="Close notifications" onClick={() => { setOpen(false); button.current?.focus() }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
            </button>
          </div>
          {items.length === 0 && <div className="p-4 text-sm text-ops-mute">You're all caught up.</div>}
          {items.map((n) => (
            <Link key={n.id} to={n.link || '#'} onClick={() => { read(n); setOpen(false) }}
              className={`block min-w-0 whitespace-normal break-words rounded-xl p-3 text-sm transition-colors hover:bg-ops-raised ${n.read ? 'opacity-60' : ''}`}>
              <div className="font-semibold text-white">{n.title}</div>
              {n.body && <div className="text-xs text-ops-mute">{n.body}</div>}
              <div className="mt-1 text-xs text-ops-mute">{fmtDate(n.created_at)}</div>
            </Link>
          ))}
        </motion.div>
      )}</AnimatePresence>
    </div>
  )
}

const linkCls = ({ isActive }) => `nav-motion inline-flex min-h-11 items-center rounded-full px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-ops-raised text-white' : 'text-ops-mute hover:text-white'}`

export function SiteLayout() {
  const { user, logout, isStaff } = useAuth()
  const nav = useNavigate()
  const [menu, setMenu] = useState(false)
  const [theme, setTheme] = useState(currentTheme)
  const { key } = useLocation()
  const menuId = useId()
  const menuButton = useRef(null)
  const signOut = () => { logout(); nav('/') }

  useEffect(() => { setMenu(false) }, [key])
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1280px)')
    const closeOnDesktop = (event) => { if (event.matches) setMenu(false) }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [])

  return (
    <div className="min-h-screen">
      <header className="sticky top-2 z-30 mx-auto mt-2 max-w-7xl px-2 sm:top-3 sm:mt-3 sm:px-3" onKeyDown={event => {
        if (event.key === 'Escape' && menu) { setMenu(false); menuButton.current?.focus() }
      }}>
        <div className="relative flex items-center justify-between gap-1 rounded-full bg-ops-card/90 py-1.5 pl-2.5 pr-1.5 shadow-lg shadow-black/10 ring-1 ring-ops-line/70 backdrop-blur-xl sm:gap-2 sm:pl-5 sm:pr-2">
          <Link to="/" className="flex min-h-11 shrink-0 items-center gap-1 font-display text-lg font-extrabold tracking-tight text-white sm:gap-2 sm:text-xl">
            <svg width="22" height="22" className="shrink-0" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="rgb(var(--accent))" strokeWidth="3.4" strokeDasharray="9 3.2" strokeLinecap="round" /></svg>
            OPSKe
          </Link>
          <nav className="hidden items-center whitespace-nowrap xl:flex" aria-label="Main">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={linkCls}>{n.label}</NavLink>)}
          </nav>
          <div className="flex items-center gap-1 whitespace-nowrap sm:gap-1.5">
            <div className="hidden sm:block"><ThemeToggle value={theme} onChange={setTheme} /></div>
            {user ? (
              <>
                <Bell key={key} />
                <Link className="btn-primary !px-2.5 sm:!px-5" to="/dashboard">Dashboard</Link>
                {isStaff && <Link className="btn-ghost hidden xl:inline-flex" to={user.role === 'moderator' ? '/admin/tournament-registration' : '/admin/mythic-circle'}>Admin</Link>}
                <button type="button" className="btn-ghost hidden xl:inline-flex" onClick={signOut}>Log out</button>
              </>
            ) : (
              <>
                <Link aria-label="Member login" className="btn-ghost shrink-0 !px-2.5 sm:!px-5" to="/login"><span className="sm:hidden">Log in</span><span className="hidden sm:inline">Member login</span></Link>
                <Link className="btn-primary shrink-0 !px-2.5 sm:!px-5" to="/join-clan">Join clan</Link>
              </>
            )}
            <button ref={menuButton} type="button" className="btn-ghost h-11 w-11 shrink-0 !px-0 xl:hidden" onClick={() => setMenu(!menu)} aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} aria-controls={menuId}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={menu ? 'M6 6l12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'} /></svg>
            </button>
          </div>
        </div>
        <AnimatePresence>{menu && (
          <motion.nav initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .18 }} id={menuId} className="motion-panel mt-2 max-h-[70dvh] overflow-y-auto overscroll-contain rounded-3xl bg-ops-card p-3 shadow-xl ring-1 ring-ops-line xl:hidden" aria-label="Main">
            <div className="flex flex-col gap-1">
              {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={linkCls} onClick={() => setMenu(false)}>{n.label}</NavLink>)}
              {user && <>
                <NavLink className={linkCls} to="/dashboard" end onClick={() => setMenu(false)}>My dashboard</NavLink>
                <NavLink className={linkCls} to="/dashboard/mythic-circle" onClick={() => setMenu(false)}>My circle</NavLink>
                {isStaff && <NavLink className={linkCls} to={user.role === 'moderator' ? '/admin/tournament-registration' : '/admin/mythic-circle'} onClick={() => setMenu(false)}>Admin</NavLink>}
                <button type="button" className="min-h-11 rounded-full px-3 text-left text-sm font-medium text-ops-mute hover:bg-ops-raised" onClick={() => { setMenu(false); signOut() }}>Log out</button>
              </>}
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-ops-line px-3 pt-2 text-sm sm:hidden"><span>Appearance</span><ThemeToggle value={theme} onChange={setTheme} /></div>
          </motion.nav>
        )}</AnimatePresence>
      </header>
      <MotionPage className="mx-auto min-w-0 max-w-6xl px-4 pb-12 pt-6 sm:pb-16 sm:pt-10 sm:px-6"><Outlet /></MotionPage>
      <footer className="mx-auto max-w-6xl px-6 pb-10 text-sm text-ops-mute">OPS Esports. Official results and member services. <Link to="/clan-rules" className="link ml-2 inline-block py-2">Clan rules</Link></footer>
    </div>
  )
}

export const ADMIN_NAV = [
  { to: '/admin/tournament-registration', label: 'Tournament registration', roles: ['moderator', 'clan_verifier', 'results_admin'] },
  { to: '/admin/roster', label: 'Clan roster', roles: ['clan_verifier'] },
  { to: '/admin/community', label: 'Community', roles: ['moderator', 'clan_verifier', 'content_admin', 'results_admin'] },
  { to: '/admin/clan-requests', label: 'Clan join requests', roles: ['clan_verifier'] },
  { to: '/admin/accounts', label: 'Website accounts', roles: ['clan_verifier'] },
  { to: '/admin/mythic-circle', label: 'Mythic Circle', end: true, roles: ['finance_admin', 'clan_verifier'] },
  { to: '/admin/mythic-circle/verification', label: 'Clan Verification', roles: ['clan_verifier'] },
  { to: '/admin/mythic-circle/cohorts', label: 'Cohorts', roles: ['finance_admin'] },
  { to: '/admin/mythic-circle/contributions', label: 'Contributions', roles: ['finance_admin'] },
  { to: '/admin/mythic-circle/payouts', label: 'Payouts', roles: ['finance_admin'] },
  { to: '/admin/results', label: 'Tournament Results', roles: ['content_admin', 'results_admin', 'moderator'] },
  { to: '/admin/announcements', label: 'Announcements', roles: ['moderator', 'content_admin', 'finance_admin'] },
  { to: '/admin/activity', label: 'Audit trail', roles: ['super_admin'] },
]

export function AdminLayout() {
  const { user, ready, isStaff, hasRole, logout } = useAuth()
  const nav = useNavigate()
  if (!ready) return null
  if (!user) return <Navigate to="/login" replace />
  if (!isStaff) return <Navigate to="/" replace />
  const items = ADMIN_NAV.filter((i) => hasRole(...i.roles))
  return (
    <div className="min-h-screen gap-4 p-3 lg:flex">
      <aside className="mb-3 rounded-[28px] bg-ops-card p-3 lg:sticky lg:top-3 lg:mb-0 lg:h-[calc(100dvh-1.5rem)] lg:w-64 lg:shrink-0 lg:overflow-y-auto">
        <div className="flex items-center justify-between px-2 py-2">
          <Link to="/" className="flex shrink-0 items-center gap-2 font-display text-xl font-extrabold text-white">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="rgb(var(--accent))" strokeWidth="3.4" strokeDasharray="9 3.2" strokeLinecap="round" /></svg>
            OPS Admin
          </Link>
          <ThemeToggle />
        </div>
        <nav className="mt-2 flex max-w-full gap-1 overflow-x-auto pb-2 lg:block lg:space-y-1 lg:pb-0" aria-label="Admin">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end}
              className={({ isActive }) => `block shrink-0 whitespace-nowrap rounded-2xl px-4 py-2.5 text-sm font-medium transition-colors ${isActive ? 'bg-ops-accent text-ops-on-accent' : 'text-slate-300 hover:bg-ops-raised'}`}>{i.label}</NavLink>
          ))}
        </nav>
        <div className="mt-4 border-t border-ops-line/60 px-2 pt-4 text-sm">
          <div className="font-semibold text-white">{user.gamer_tag}</div>
          <div className="text-ops-mute">{user.role.replace('_', ' ')}</div>
          <button className="mt-3 text-ops-link underline underline-offset-2" onClick={() => { logout(); nav('/') }}>Log out</button>
        </div>
      </aside>
      <MotionPage className="min-w-0 flex-1 px-1 py-2 sm:px-3 lg:px-6 lg:py-6"><Outlet /></MotionPage>
    </div>
  )
}

export function RequireAuth({ children }) {
  const { pathname, search, hash } = useLocation()
  const { user, ready } = useAuth()
  if (!ready) return null
  return user ? children : <Navigate to="/login" state={{ returnTo: pathname + search + hash }} replace />
}
