import { createHashRouter, Navigate, Outlet } from 'react-router-dom'
import { Suspense, lazy } from 'react'
import { useAuthStore } from './store/auth'
import { LandingAuth }  from './pages/victim/LandingAuth'   // eager — shown immediately on cold open
import { StaffLogin }   from './pages/StaffLogin'           // eager — staff/agency entry point
import { LoadingState } from './components/ui/LoadingState'

// All other pages are lazy — each role group only downloads its own code.
// A victim never downloads admin/agency/responder chunks; an admin never
// downloads victim/responder chunks, etc.

// ── Public / auth ────────────────────────────────────────────────────────────
const DevLogin       = lazy(() => import('./pages/DevLogin').then(m => ({ default: m.DevLogin })))
const ProfileLogin   = lazy(() => import('./pages/victim/ProfileLogin').then(m => ({ default: m.ProfileLogin })))
const GuestChallenge = lazy(() => import('./pages/victim/GuestChallenge').then(m => ({ default: m.GuestChallenge })))
const VictimSignup   = lazy(() => import('./pages/victim/VictimSignup').then(m => ({ default: m.VictimSignup })))

// ── Victim ───────────────────────────────────────────────────────────────────
const HomeScreen           = lazy(() => import('./pages/victim/HomeScreen').then(m => ({ default: m.HomeScreen })))
const SOSCenter            = lazy(() => import('./pages/victim/SOSCenter').then(m => ({ default: m.SOSCenter })))
const SOSReport            = lazy(() => import('./pages/victim/SOSReport').then(m => ({ default: m.SOSReport })))
const IncidentHistory      = lazy(() => import('./pages/victim/IncidentHistory').then(m => ({ default: m.IncidentHistory })))
const ResponseTracking     = lazy(() => import('./pages/victim/ResponseTracking').then(m => ({ default: m.ResponseTracking })))
const ResponseTrackingList = lazy(() => import('./pages/victim/ResponseTrackingList').then(m => ({ default: m.ResponseTrackingList })))
const RescueFeedback       = lazy(() => import('./pages/victim/RescueFeedback').then(m => ({ default: m.RescueFeedback })))
const VictimAssistant      = lazy(() => import('./pages/victim/VictimAssistant').then(m => ({ default: m.VictimAssistant })))
const LocalMap             = lazy(() => import('./pages/victim/LocalMap').then(m => ({ default: m.LocalMap })))
const VictimSettings       = lazy(() => import('./pages/victim/VictimSettings').then(m => ({ default: m.VictimSettings })))

// ── Responder ────────────────────────────────────────────────────────────────
const ResponderLayout   = lazy(() => import('./pages/responder/ResponderLayout').then(m => ({ default: m.ResponderLayout })))
const ResponderHome     = lazy(() => import('./pages/responder/ResponderHome').then(m => ({ default: m.ResponderHome })))
const VictimQueue       = lazy(() => import('./pages/responder/VictimQueue').then(m => ({ default: m.VictimQueue })))
const RescueDetail      = lazy(() => import('./pages/responder/RescueDetail').then(m => ({ default: m.RescueDetail })))
const FieldMap          = lazy(() => import('./pages/responder/FieldMap').then(m => ({ default: m.FieldMap })))
const ResponderSettings = lazy(() => import('./pages/responder/ResponderSettings').then(m => ({ default: m.ResponderSettings })))
const ResponderHistory  = lazy(() => import('./pages/responder/ResponderHistory').then(m => ({ default: m.ResponderHistory })))
const ResponderAssistant = lazy(() => import('./pages/responder/ResponderAssistant').then(m => ({ default: m.ResponderAssistant })))

// ── Admin ────────────────────────────────────────────────────────────────────
const AdminLayout          = lazy(() => import('./pages/admin/AdminLayout').then(m => ({ default: m.AdminLayout })))
const CommandCenter        = lazy(() => import('./pages/admin/CommandCenter').then(m => ({ default: m.CommandCenter })))
const VictimTable          = lazy(() => import('./pages/admin/VictimTable').then(m => ({ default: m.VictimTable })))
const ConstituentRegistry  = lazy(() => import('./pages/admin/ConstituentRegistry').then(m => ({ default: m.ConstituentRegistry })))
const PolicyIntelligence   = lazy(() => import('./pages/admin/PolicyIntelligence').then(m => ({ default: m.PolicyIntelligence })))
const RespondersView       = lazy(() => import('./pages/admin/RespondersView').then(m => ({ default: m.RespondersView })))
const AdminStaffManagement = lazy(() => import('./pages/admin/StaffManagement').then(m => ({ default: m.StaffManagement })))
const EvacuationCenters    = lazy(() => import('./pages/admin/EvacuationCenters').then(m => ({ default: m.EvacuationCenters })))
const SITREP               = lazy(() => import('./pages/admin/SITREP').then(m => ({ default: m.SITREP })))
const EmergencyReport      = lazy(() => import('./pages/admin/EmergencyReport').then(m => ({ default: m.EmergencyReport })))
const BarangaysComparison  = lazy(() => import('./pages/admin/BarangaysComparison').then(m => ({ default: m.BarangaysComparison })))
const LoginCredentials     = lazy(() => import('./pages/admin/LoginCredentials').then(m => ({ default: m.LoginCredentials })))
const AdminSettings        = lazy(() => import('./pages/admin/AdminSettings').then(m => ({ default: m.AdminSettings })))
const AuditLogs            = lazy(() => import('./pages/admin/AuditLogs'))   // default export
const ResponseFeedback     = lazy(() => import('./pages/admin/ResponseFeedback').then(m => ({ default: m.ResponseFeedback })))
const SituationalAwareness = lazy(() => import('./pages/admin/SituationalAwareness').then(m => ({ default: m.SituationalAwareness })))
const AdminAnalytics       = lazy(() => import('./pages/admin/AdminAnalytics').then(m => ({ default: m.AdminAnalytics })))
const SuperAdminHome       = lazy(() => import('./pages/admin/SuperAdminHome').then(m => ({ default: m.SuperAdminHome })))
const SystemHealth         = lazy(() => import('./pages/admin/SystemHealth').then(m => ({ default: m.SystemHealth })))

// ── Camp Manager ─────────────────────────────────────────────────────────────
const CampManagerLayout   = lazy(() => import('./pages/camp_manager/CampManagerLayout').then(m => ({ default: m.CampManagerLayout })))
const CampDashboard       = lazy(() => import('./pages/camp_manager/CampDashboard'))
const EvacueeManagement   = lazy(() => import('./pages/camp_manager/EvacueeManagement'))
const HouseholdRecords    = lazy(() => import('./pages/camp_manager/HouseholdRecords'))
const OccupancyManagement = lazy(() => import('./pages/camp_manager/OccupancyManagement'))
const WelfareAssistance   = lazy(() => import('./pages/camp_manager/WelfareAssistance'))
const ReliefInventory     = lazy(() => import('./pages/camp_manager/ReliefInventory'))
const EvacuationReports   = lazy(() => import('./pages/camp_manager/EvacuationReports'))
const CampSettings        = lazy(() => import('./pages/camp_manager/CampSettings'))

// ── Agency ───────────────────────────────────────────────────────────────────
const AgencyLayout          = lazy(() => import('./pages/agency/AgencyLayout').then(m => ({ default: m.AgencyLayout })))
const AgencyCommandCenter   = lazy(() => import('./pages/agency/AgencyCommandCenter').then(m => ({ default: m.AgencyCommandCenter })))
const AgencyVictimTable     = lazy(() => import('./pages/agency/AgencyVictimTable').then(m => ({ default: m.AgencyVictimTable })))
const AgencyEmergencyReport = lazy(() => import('./pages/agency/AgencyEmergencyReport').then(m => ({ default: m.AgencyEmergencyReport })))
const AgencySettings        = lazy(() => import('./pages/agency/AgencySettings').then(m => ({ default: m.AgencySettings })))
const AgencyServiceFeedback = lazy(() => import('./pages/agency/AgencyServiceFeedback').then(m => ({ default: m.AgencyServiceFeedback })))
const AgencyAnalytics       = lazy(() => import('./pages/agency/AgencyAnalytics').then(m => ({ default: m.AgencyAnalytics })))
const AgencyRescueUpdates   = lazy(() => import('./pages/agency/AgencyRescueUpdates').then(m => ({ default: m.AgencyRescueUpdates })))

// Wraps any lazy route element with a Suspense boundary + consistent spinner
const Lazy = ({ children }) => <Suspense fallback={<LoadingState />}>{children}</Suspense>

function RoleGuard({ allowed }) {
  const { role, isAuthenticated } = useAuthStore()
  if (!isAuthenticated()) return <Navigate to="/" replace />
  if (!allowed.includes(role)) return <Navigate to="/" replace />
  return <Outlet />
}

export const router = createHashRouter([
  { path: '/',         element: <LandingAuth /> },
  { path: '/staff-login', element: <StaffLogin /> },

  // Dev-only role selector — excluded from production builds at compile time
  ...(import.meta.env.DEV ? [{ path: '/dev', element: <Lazy><DevLogin /></Lazy> }] : []),

  { path: '/login',  element: <Lazy><ProfileLogin /></Lazy> },
  { path: '/guest',  element: <Lazy><GuestChallenge /></Lazy> },
  { path: '/signup', element: <Lazy><VictimSignup /></Lazy> },

  // ── Victim ─────────────────────────────────────────────────────────────────
  {
    element: <RoleGuard allowed={['victim']} />,
    children: [
      { path: '/home',              element: <Lazy><HomeScreen /></Lazy> },
      { path: '/sos',               element: <Lazy><SOSCenter /></Lazy> },
      { path: '/sos/new',           element: <Lazy><SOSReport /></Lazy> },
      { path: '/sos/history',       element: <Lazy><IncidentHistory /></Lazy> },
      { path: '/sos/tracking',      element: <Lazy><ResponseTrackingList /></Lazy> },
      { path: '/sos/:id/feedback',  element: <Lazy><RescueFeedback /></Lazy> },
      { path: '/sos/:id',           element: <Lazy><ResponseTracking /></Lazy> },
      { path: '/assistant',         element: <Lazy><VictimAssistant /></Lazy> },
      { path: '/map',               element: <Lazy><LocalMap /></Lazy> },
      { path: '/settings',          element: <Lazy><VictimSettings /></Lazy> },
    ],
  },

  // ── Responder — ResponderLayout wraps all children so the SOS alert system ─
  // (subscription, polling, toast, pulse overlay) stays mounted during navigation
  {
    element: <RoleGuard allowed={['responder']} />,
    children: [{
      element: <Lazy><ResponderLayout /></Lazy>,
      children: [
        { path: '/responder',              element: <Lazy><ResponderHome /></Lazy> },
        { path: '/responder/queue',        element: <Lazy><VictimQueue /></Lazy> },
        { path: '/responder/queue/history',element: <Lazy><ResponderHistory /></Lazy> },
        { path: '/responder/rescue/:id',   element: <Lazy><RescueDetail /></Lazy> },
        { path: '/responder/map',          element: <Lazy><FieldMap /></Lazy> },
        { path: '/responder/assistant',    element: <Lazy><ResponderAssistant /></Lazy> },
        { path: '/responder/settings',     element: <Lazy><ResponderSettings /></Lazy> },
      ],
    }],
  },

  // ── Admin — AdminLayout persists across navigation ──────────────────────────
  {
    element: <RoleGuard allowed={['admin']} />,
    children: [{
      element: <Lazy><AdminLayout /></Lazy>,
      children: [
        { path: '/admin',                     element: <Lazy><CommandCenter /></Lazy> },
        { path: '/admin/victims',             element: <Lazy><VictimTable /></Lazy> },
        { path: '/admin/constituents',        element: <Lazy><ConstituentRegistry /></Lazy> },
        { path: '/admin/policy-intelligence', element: <Lazy><PolicyIntelligence /></Lazy> },
        { path: '/admin/responders',          element: <Lazy><RespondersView /></Lazy> },
        { path: '/admin/staff',               element: <Lazy><AdminStaffManagement /></Lazy> },
        { path: '/admin/evacuation-centers',  element: <Lazy><EvacuationCenters /></Lazy> },
        { path: '/admin/sitrep',              element: <Lazy><SITREP /></Lazy> },
        { path: '/admin/emergency-report',    element: <Lazy><EmergencyReport /></Lazy> },
        { path: '/admin/barangays-comparison',element: <Lazy><BarangaysComparison /></Lazy> },
        { path: '/admin/credentials',         element: <Lazy><LoginCredentials /></Lazy> },
        { path: '/admin/settings',            element: <Lazy><AdminSettings /></Lazy> },
        { path: '/admin/audit-logs',          element: <Lazy><AuditLogs /></Lazy> },
        { path: '/admin/response-feedback',   element: <Lazy><ResponseFeedback /></Lazy> },
        { path: '/admin/analytics',           element: <Lazy><AdminAnalytics /></Lazy> },
        { path: '/admin/situational-awareness',element: <Lazy><SituationalAwareness /></Lazy> },
        { path: '/admin/system-health',       element: <Lazy><SystemHealth /></Lazy> },
      ],
    }],
  },

  // ── Super Admin ─────────────────────────────────────────────────────────────
  {
    element: <RoleGuard allowed={['superadmin']} />,
    children: [
      { path: '/superadmin', element: <Lazy><SuperAdminHome /></Lazy> },
    ],
  },

  // ── Agency ──────────────────────────────────────────────────────────────────
  {
    element: <RoleGuard allowed={['response_agency']} />,
    children: [{
      element: <Lazy><AgencyLayout /></Lazy>,
      children: [
        { path: '/agency',                   element: <Lazy><AgencyCommandCenter /></Lazy> },
        { path: '/agency/victims',           element: <Lazy><AgencyVictimTable /></Lazy> },
        { path: '/agency/rescue-updates',    element: <Lazy><AgencyRescueUpdates /></Lazy> },
        { path: '/agency/reports',           element: <Lazy><AgencyEmergencyReport /></Lazy> },
        { path: '/agency/analytics',         element: <Lazy><AgencyAnalytics /></Lazy> },
        { path: '/agency/settings',          element: <Lazy><AgencySettings /></Lazy> },
        { path: '/agency/service-feedback',  element: <Lazy><AgencyServiceFeedback /></Lazy> },
      ],
    }],
  },

  // ── Camp Manager ────────────────────────────────────────────────────────────
  {
    element: <RoleGuard allowed={['camp_manager']} />,
    children: [{
      element: <Lazy><CampManagerLayout /></Lazy>,
      children: [
        { path: '/camp',              element: <Lazy><CampDashboard /></Lazy> },
        { path: '/camp/evacuees',     element: <Lazy><EvacueeManagement /></Lazy> },
        { path: '/camp/households',   element: <Lazy><HouseholdRecords /></Lazy> },
        { path: '/camp/occupancy',    element: <Lazy><OccupancyManagement /></Lazy> },
        { path: '/camp/welfare',      element: <Lazy><WelfareAssistance /></Lazy> },
        { path: '/camp/inventory',    element: <Lazy><ReliefInventory /></Lazy> },
        { path: '/camp/reports',      element: <Lazy><EvacuationReports /></Lazy> },
        { path: '/camp/settings',     element: <Lazy><CampSettings /></Lazy> },
      ],
    }],
  },

  { path: '*', element: <Navigate to="/" replace /> },
])
