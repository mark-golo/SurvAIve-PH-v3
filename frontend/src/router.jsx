import { createHashRouter, Navigate, Outlet } from 'react-router-dom'
import { Suspense, lazy } from 'react'
import { useAuthStore } from './store/auth'
import { DevLogin }   from './pages/DevLogin'
import { StaffLogin } from './pages/StaffLogin'
import { LoadingState } from './components/ui/LoadingState'

// Heavy route groups are lazy-loaded to keep the main bundle lean.
const SituationalAwareness = lazy(() => import('./pages/admin/SituationalAwareness').then(m => ({ default: m.SituationalAwareness })))
const AdminAnalytics       = lazy(() => import('./pages/admin/AdminAnalytics').then(m => ({ default: m.AdminAnalytics })))
const ResponderAssistant   = lazy(() => import('./pages/responder/ResponderAssistant').then(m => ({ default: m.ResponderAssistant })))

const Lazy = ({ children }) => <Suspense fallback={<LoadingState />}>{children}</Suspense>

// Victim pages
import { LandingAuth }     from './pages/victim/LandingAuth'
import { ProfileLogin }    from './pages/victim/ProfileLogin'
import { GuestChallenge }  from './pages/victim/GuestChallenge'
import { VictimSignup }   from './pages/victim/VictimSignup'
import { HomeScreen }      from './pages/victim/HomeScreen'
import { SOSReport }        from './pages/victim/SOSReport'
import { SOSCenter }        from './pages/victim/SOSCenter'
import { IncidentHistory }  from './pages/victim/IncidentHistory'
import { ResponseTracking }     from './pages/victim/ResponseTracking'
import { ResponseTrackingList } from './pages/victim/ResponseTrackingList'
import { RescueFeedback }   from './pages/victim/RescueFeedback'
import { VictimAssistant }  from './pages/victim/VictimAssistant'
import { LocalMap }        from './pages/victim/LocalMap'
import { VictimSettings }  from './pages/victim/VictimSettings'

// Responder pages
import { ResponderLayout }   from './pages/responder/ResponderLayout'
import { ResponderHome }     from './pages/responder/ResponderHome'
import { VictimQueue }       from './pages/responder/VictimQueue'
import { RescueDetail }      from './pages/responder/RescueDetail'
import { FieldMap }          from './pages/responder/FieldMap'
import { ResponderSettings } from './pages/responder/ResponderSettings'
import { ResponderHistory }  from './pages/responder/ResponderHistory'

// Admin pages
import { AdminLayout }         from './pages/admin/AdminLayout'
import { CommandCenter }       from './pages/admin/CommandCenter'
import { VictimTable }         from './pages/admin/VictimTable'
import { ConstituentRegistry } from './pages/admin/ConstituentRegistry'

import { PolicyIntelligence }  from './pages/admin/PolicyIntelligence'
import { RespondersView }      from './pages/admin/RespondersView'
import { StaffManagement as AdminStaffManagement } from './pages/admin/StaffManagement'
import { EvacuationCenters } from './pages/admin/EvacuationCenters'

import { LoginCredentials }        from './pages/admin/LoginCredentials'
import { SITREP }                 from './pages/admin/SITREP'
import { EmergencyReport }        from './pages/admin/EmergencyReport'
import { AdminSettings }          from './pages/admin/AdminSettings'
import AuditLogs                  from './pages/admin/AuditLogs'
import { ResponseFeedback }       from './pages/admin/ResponseFeedback'
import { BarangaysComparison }    from './pages/admin/BarangaysComparison'


// SuperAdmin pages
import { SuperAdminHome } from './pages/admin/SuperAdminHome'
import { SystemHealth }  from './pages/admin/SystemHealth'

// Agency pages
import { AgencyLayout }           from './pages/agency/AgencyLayout'
import { AgencyCommandCenter }    from './pages/agency/AgencyCommandCenter'
import { AgencyVictimTable }      from './pages/agency/AgencyVictimTable'
import { AgencyEmergencyReport }  from './pages/agency/AgencyEmergencyReport'
import { AgencySettings }         from './pages/agency/AgencySettings'
import { AgencyServiceFeedback }  from './pages/agency/AgencyServiceFeedback'
// AgencyAnalytics wraps AdminAnalytics — lazy-load to prevent pulling AdminAnalytics into the main bundle
const AgencyAnalytics = lazy(() => import('./pages/agency/AgencyAnalytics').then(m => ({ default: m.AgencyAnalytics })))


function RoleGuard({ allowed }) {
  const { role, isAuthenticated } = useAuthStore()
  if (!isAuthenticated()) return <Navigate to="/" replace />
  if (!allowed.includes(role)) return <Navigate to="/" replace />
  return <Outlet />
}

export const router = createHashRouter([
  { path: '/',          element: <LandingAuth /> },
  // Development-only role selector — excluded from production builds at compile time.
  // Never accessible at /#/dev in a production Vite build (import.meta.env.DEV === false).
  ...(import.meta.env.DEV ? [{ path: '/dev', element: <DevLogin /> }] : []),
  { path: '/staff-login',  element: <StaffLogin /> },
  { path: '/login',     element: <ProfileLogin /> },
  { path: '/guest',     element: <GuestChallenge /> },
  { path: '/signup',   element: <VictimSignup /> },

  // Victim routes (victim role or guest)
  {
    element: <RoleGuard allowed={['victim']} />,
    children: [
      { path: '/home',             element: <HomeScreen /> },
      { path: '/sos',             element: <SOSCenter /> },
      { path: '/sos/new',         element: <SOSReport /> },
      { path: '/sos/history',     element: <IncidentHistory /> },
      { path: '/sos/tracking',      element: <ResponseTrackingList /> },
      { path: '/sos/:id/feedback', element: <RescueFeedback /> },
      { path: '/sos/:id',          element: <ResponseTracking /> },
      { path: '/assistant',       element: <VictimAssistant /> },
      { path: '/map',      element: <LocalMap /> },
      { path: '/settings', element: <VictimSettings /> },
    ],
  },

  // Responder routes — wrapped in ResponderLayout so the emergency alert system
  // (Supabase subscription, polling, toast, pulse overlay) mounts for every page.
  {
    element: <RoleGuard allowed={['responder']} />,
    children: [{
      element: <ResponderLayout />,
      children: [
        { path: '/responder',              element: <ResponderHome /> },
        { path: '/responder/queue',         element: <VictimQueue /> },
        { path: '/responder/queue/history', element: <ResponderHistory /> },
        { path: '/responder/rescue/:id',   element: <RescueDetail /> },
        { path: '/responder/map',          element: <FieldMap /> },
        { path: '/responder/assistant',    element: <Lazy><ResponderAssistant /></Lazy> },
        { path: '/responder/settings',     element: <ResponderSettings /> },
      ],
    }],
  },

  // Admin routes — single AdminLayout instance wraps all children so alert
  // state persists across navigation (never remounts between pages)
  {
    element: <RoleGuard allowed={['admin']} />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { path: '/admin',                     element: <CommandCenter /> },
          { path: '/admin/victims',             element: <VictimTable /> },
          { path: '/admin/constituents',        element: <ConstituentRegistry /> },

          { path: '/admin/policy-intelligence',  element: <PolicyIntelligence /> },
          { path: '/admin/responders',          element: <RespondersView /> },
          { path: '/admin/staff',               element: <AdminStaffManagement /> },
          { path: '/admin/evacuation-centers',  element: <EvacuationCenters /> },
          { path: '/admin/sitrep',              element: <SITREP /> },
          { path: '/admin/emergency-report',        element: <EmergencyReport /> },
          { path: '/admin/barangays-comparison', element: <BarangaysComparison /> },
          { path: '/admin/credentials',          element: <LoginCredentials /> },
          { path: '/admin/settings',             element: <AdminSettings /> },
          { path: '/admin/audit-logs',           element: <AuditLogs /> },
          { path: '/admin/response-feedback',      element: <ResponseFeedback /> },
          { path: '/admin/analytics',             element: <Lazy><AdminAnalytics /></Lazy> },
          { path: '/admin/situational-awareness', element: <Lazy><SituationalAwareness /></Lazy> },
          { path: '/admin/system-health',         element: <SystemHealth /> },

        ],
      },
    ],
  },

  // Super Admin routes — legacy DOST/Superadmin role, kept for historical continuity.
  // Per roadmap §1.2: classify as legacy, do not expand; pending reconciliation decision.
  {
    element: <RoleGuard allowed={['superadmin']} />,
    children: [
      { path: '/superadmin', element: <SuperAdminHome /> },
    ],
  },

  // Response Agency routes
  {
    element: <RoleGuard allowed={['response_agency']} />,
    children: [
      {
        element: <AgencyLayout />,
        children: [
          { path: '/agency',            element: <AgencyCommandCenter />   },
          { path: '/agency/victims',    element: <AgencyVictimTable />     },
          { path: '/agency/reports',    element: <AgencyEmergencyReport /> },
          { path: '/agency/analytics',  element: <Lazy><AgencyAnalytics /></Lazy> },
          { path: '/agency/settings',          element: <AgencySettings />         },
          { path: '/agency/service-feedback',  element: <AgencyServiceFeedback />  },
        ],
      },
    ],
  },

{ path: '*', element: <Navigate to="/" replace /> },
])
