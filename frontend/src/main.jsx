import React from 'react'
import { LazyMotion, MotionConfig } from 'motion/react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/instrument-sans'
import './index.css'
import { AuthProvider } from './lib/auth'
import { AdminLayout, RequireAuth, SiteLayout } from './components/Layout'
import { AnnouncementDetail, Announcements, Home, Login, ResultDetail, Results } from './pages/Public'
import { MythicDashboard, MythicLanding } from './pages/Mythic'
import { Cohorts, Contributions, MythicOverview, Payouts, Verification } from './pages/admin/MythicAdmin'
import ResultsAdmin from './pages/admin/ResultsAdmin'
import AnnouncementsAdmin from './pages/admin/AnnouncementsAdmin'
import JoinClan from './pages/JoinClan'
import ClanRules from './pages/ClanRules'
import { TournamentEntry, TournamentList, TournamentOrganizer, TournamentStatus } from './pages/TournamentRegistration'
import { ApplicationStatus, ClanRoster, CommunityAdmin, MyScrims, SeasonStandings } from './pages/Community'
import ClanRequests from './pages/admin/ClanRequests'
import AccountsAdmin from './pages/admin/AccountsAdmin'
import PasswordRecovery from './pages/PasswordRecovery'
import MemberDashboard from './pages/MemberDashboard'
import AuditTrail from './pages/admin/AuditTrail'
import AppLoader from './components/AppLoader'
import SeasonalProvider from './components/seasonal/SeasonalProvider'
import SeasonalThemes from './pages/admin/SeasonalThemes'
import { trackStartup } from './lib/startup'

const loadMotionFeatures = () => trackStartup(() => import('./lib/motionFeatures').then(module => module.default))

/* In the existing OPS app: mount these <Route>s inside your router and reuse your layouts. */
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <MotionConfig reducedMotion="user"><LazyMotion features={loadMotionFeatures} strict><AuthProvider><SeasonalProvider><AppLoader>
        <Routes>
          <Route element={<SiteLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<PasswordRecovery />} />
            <Route path="/reset-password" element={<PasswordRecovery key="reset" reset />} />
            <Route path="/register" element={<Login register />} />
            <Route path="/application-status" element={<ApplicationStatus />} />
            <Route path="/tournaments" element={<TournamentList />} />
            <Route path="/tournaments/status" element={<TournamentStatus />} />
            <Route path="/tournaments/:id" element={<TournamentEntry />} />
            <Route path="/roster" element={<Navigate to="/admin/roster" replace />} />
            <Route path="/season" element={<SeasonStandings />} />
            <Route path="/dashboard" element={<RequireAuth><MemberDashboard /></RequireAuth>} />
            <Route path="/my-scrims" element={<RequireAuth><MyScrims /></RequireAuth>} />
            <Route path="/join-clan" element={<JoinClan />} />
            <Route path="/clan-rules" element={<ClanRules />} />
            <Route path="/mythic-circle" element={<MythicLanding />} />
            <Route path="/dashboard/mythic-circle" element={<RequireAuth><MythicDashboard /></RequireAuth>} />
            <Route path="/results" element={<Results />} />
            <Route path="/results/:id" element={<ResultDetail />} />
            <Route path="/announcements" element={<Announcements />} />
            <Route path="/announcements/:slug" element={<AnnouncementDetail />} />
          </Route>
          <Route element={<AdminLayout />}>
            <Route path="/admin/seasonal" element={<SeasonalThemes />} />
            <Route path="/admin/activity" element={<AuditTrail />} />
            <Route path="/admin/mythic-circle" element={<MythicOverview />} />
            <Route path="/admin/mythic-circle/verification" element={<Verification />} />
            <Route path="/admin/mythic-circle/cohorts" element={<Cohorts />} />
            <Route path="/admin/mythic-circle/contributions" element={<Contributions />} />
            <Route path="/admin/mythic-circle/payouts" element={<Payouts />} />
            <Route path="/admin/results" element={<ResultsAdmin />} />
            <Route path="/admin/roster" element={<ClanRoster />} />
            <Route path="/admin/tournament-registration" element={<TournamentOrganizer />} />
            <Route path="/admin/community" element={<CommunityAdmin />} />
            <Route path="/admin/clan-requests" element={<ClanRequests />} />
            <Route path="/admin/accounts" element={<AccountsAdmin />} />
            <Route path="/admin/announcements" element={<AnnouncementsAdmin />} />
          </Route>
        </Routes>
      </AppLoader></SeasonalProvider></AuthProvider></LazyMotion></MotionConfig>
    </BrowserRouter>
  </React.StrictMode>,
)
